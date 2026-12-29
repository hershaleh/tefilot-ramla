const ALLOWED_HOSTS = new Set(["maps.app.goo.gl","goo.gl","google.com","www.google.com","maps.google.com"]);
function allowed(value) {
  try { const u = new URL(value); return u.protocol === "https:" && ALLOWED_HOSTS.has(u.hostname.toLowerCase()); }
  catch { return false; }
}
function extract(value) {
  const text = String(value || "");
  let m = text.match(/@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/)
    || text.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/)
    || text.match(/[?&](?:q|query|destination|ll)=(-?\d{1,2}(?:\.\d+)?)[,%20]+(-?\d{1,3}(?:\.\d+)?)/i);
  if (m) {
    const lat=Number(m[1]), lng=Number(m[2]);
    if (Math.abs(lat)<=90 && Math.abs(lng)<=180) return {latitude:String(lat),longitude:String(lng)};
  }
  try {
    const u=new URL(text);
    for (const key of ["q","query","destination"]) {
      const q=u.searchParams.get(key);
      if (q && !/^[-+]?\d+(?:\.\d+)?[, ]+[-+]?\d+(?:\.\d+)?$/.test(q)) return {query:q};
    }
  } catch {}
  return null;
}
export async function onRequestGet({ request }) {
  const incoming=new URL(request.url);
  const target=incoming.searchParams.get("url") || "";
  if (!allowed(target)) return Response.json({error:"יש להזין קישור HTTPS תקין של Google Maps."},{status:400});
  let current=target, response=null;
  try {
    for (let i=0;i<6;i++) {
      if (!allowed(current)) return Response.json({error:"הקישור הופנה לכתובת שאינה של Google Maps."},{status:400});
      response=await fetch(current,{redirect:"manual",headers:{"User-Agent":"Mozilla/5.0 (compatible; RamlaPrayerMap/1.0)"}});
      if (response.status>=300 && response.status<400) {
        const location=response.headers.get("Location");
        if (!location) break;
        current=new URL(location,current).href;
        continue;
      }
      break;
    }
    const direct=extract(current);
    if (direct && (direct.latitude || direct.longitude)) return Response.json({...direct,resolvedUrl:current});
    if (response && response.ok) {
      const body=(await response.text()).slice(0,900000);
      const found=extract(body);
      if (found && (found.latitude || found.longitude)) return Response.json({...found,resolvedUrl:current});
    }
    return Response.json({error:"Google Maps לא חשף קואורדינטות בקישור הזה. אפשר להעתיק קישור מלא יותר או להזין מיקום ידנית."},{status:422});
  } catch {
    return Response.json({error:"לא הצלחנו לקרוא את קישור Google Maps כרגע. אפשר לנסות שוב או להזין מיקום ידנית."},{status:502});
  }
}
