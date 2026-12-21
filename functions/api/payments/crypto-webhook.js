import { dbRequest, json, sha256 } from "../../_shared/admin.js";

function constantTimeEqual(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
function createKey(){const bytes=crypto.getRandomValues(new Uint8Array(12));const hex=[...bytes].map(v=>v.toString(16).padStart(2,"0")).join("").toUpperCase();return "MART-"+hex.slice(0,8)+"-"+hex.slice(8,16)+"-"+hex.slice(16,24);}
async function verifySignature(raw,token,supplied){
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const key=await crypto.subtle.importKey("raw",digest,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(raw)));
  const expected=[...sig].map(b=>b.toString(16).padStart(2,"0")).join("");
  return constantTimeEqual(expected,supplied.toLowerCase());
}
export async function onRequestPost(context){
  const {request,env}=context;
  if(!env.CRYPTO_PAY_API_TOKEN||!env.SUPABASE_SERVICE_ROLE_KEY)return json({error:"Crypto payment webhook is not configured."},503);
  try{
    const raw=await request.text();if(raw.length>32768)return json({error:"Payload too large."},413);
    const signature=request.headers.get("crypto-pay-api-signature")||"";
    if(!await verifySignature(raw,env.CRYPTO_PAY_API_TOKEN,signature))return json({error:"Invalid signature."},401);
    const update=JSON.parse(raw);
    if(update.update_type!=="invoice_paid")return new Response("OK",{status:200});
    const notice=update.payload||{};
    const label=String(notice.payload||"");
    const invoiceId=String(notice.invoice_id||"");
    if(!label.startsWith("MARTATOR-")||!invoiceId||notice.status!=="paid")return json({error:"Invalid invoice notification."},400);
    const verified=await fetch("https://pay.crypt.bot/api/getInvoices",{
      method:"POST",headers:{"Crypto-Pay-API-Token":env.CRYPTO_PAY_API_TOKEN,"Content-Type":"application/json"},
      body:JSON.stringify({invoice_ids:invoiceId})
    });
    const check=await verified.json();
    const invoice=check.result?.items?.[0];
    if(!verified.ok||!check.ok||!invoice||invoice.status!=="paid"||String(invoice.payload)!==label)return json({error:"Invoice verification failed."},409);
    if(invoice.currency_type!=="fiat"||invoice.fiat!=="RUB")return json({error:"Unexpected invoice currency."},400);
    const asset=String(invoice.paid_asset||"");
    if(!["TON","USDT"].includes(asset))return json({error:"Unexpected paid asset."},400);
    const orderRows=await dbRequest(env,"martator_payment_orders?select=amount_rub,status&label=eq."+encodeURIComponent(label)+"&limit=1");
    const order=orderRows?.[0];if(!order)return json({error:"Unknown order."},404);
    const paidRub=Number(invoice.amount);
    if(!Number.isFinite(paidRub)||paidRub!==Number(order.amount_rub))return json({error:"Fiat amount mismatch."},409);
    const key=createKey(),keyHash=await sha256(key);
    const result=await dbRequest(env,"rpc/complete_crypto_order",{method:"POST",body:JSON.stringify({
      p_label:label,p_invoice_id:invoiceId,p_amount_rub:paidRub.toFixed(2),
      p_key_hash:keyHash,p_key_plaintext:key,p_payment_method:asset
    })});
    if(result?.status==="paid"||result?.status==="already_paid")return new Response("OK",{status:200});
    return json({error:"Order was not completed."},409);
  }catch(error){return json({error:error.message||"Crypto webhook failed."},500);}
}
