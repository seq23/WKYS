// RFC 6238 TOTP (SHA-1, 30 s, 6 digits) for a synthetic local founder's authenticator in the acceptance run.
import {createHmac} from 'node:crypto';
export function base32(secret){const a='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits='';for(const ch of String(secret).replace(/=+$/,'').toUpperCase()){const v=a.indexOf(ch);if(v<0)throw Error('TOTP secret is not base32');bits+=v.toString(2).padStart(5,'0');}
 const out=[];for(let i=0;i+8<=bits.length;i+=8)out.push(parseInt(bits.slice(i,i+8),2));return Buffer.from(out);}
export function totp(secret,now=Date.now()){const c=Buffer.alloc(8);c.writeBigUInt64BE(BigInt(Math.floor(now/30000)));const h=createHmac('sha1',base32(secret)).update(c).digest();const o=h[h.length-1]&15;return String(((h.readUInt32BE(o)&0x7fffffff)%1000000)).padStart(6,'0');}
