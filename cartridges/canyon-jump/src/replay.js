/* Canyon Jump replays: seed + level + per-tick sim inputs, run-length encoded. Pure, no DOM (browser + node).
   A replay re-simulates exactly because the sim is deterministic and analog inputs are quantized to 1/100 *before*
   they reach the sim (quant()), so what is recorded is bit-for-bit what was simulated.
   Code format: "CJR1." + base64url(JSON { v, level, seed, build, simHash, ticks, rle: [[count, token], ...], result }).
   Share format: "CJZ1.<level>." + base64url(deflate-raw(JSON)), ~5x smaller, used in links (index.html#replay=CJZ1.…).
   The level id rides in clear text so level-select can pick the sim synchronously; decoding the body is async in the
   browser (DecompressionStream) and sync in node (zlib). Both formats are accepted everywhere. */
(function (root) {
  'use strict';
  // Tiny sync deflate-raw (fflate deflateSync, tree-shaken). iOS Safari's CompressionStream('deflate-raw')
  // can stall or omit a trailing flush, which made SHARE REPLAY fall back to a huge CJR1 .txt download.
  var __FFLATE=(()=>{var tr=Object.defineProperty;var Dr=Object.getOwnPropertyDescriptor;var Tr=Object.getOwnPropertyNames;var Cr=Object.prototype.hasOwnProperty;var Ir=(r,n)=>{for(var i in n)tr(r,i,{get:n[i],enumerable:!0})},Zr=(r,n,i,e)=>{if(n&&typeof n=="object"||typeof n=="function")for(let t of Tr(n))!Cr.call(r,t)&&t!==i&&tr(r,t,{get:()=>n[t],enumerable:!(e=Dr(n,t))||e.enumerable});return r};var Br=r=>Zr(tr({},"__esModule",{value:!0}),r);var Rr={};Ir(Rr,{deflateSync:()=>Ur});var B=Uint8Array,M=Uint16Array,sr=Int32Array,fr=new B([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),hr=new B([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),pr=new B([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),mr=function(r,n){for(var i=new M(31),e=0;e<31;++e)i[e]=n+=1<<r[e-1];for(var t=new sr(i[30]),e=1;e<30;++e)for(var a=i[e];a<i[e+1];++a)t[a]=a-i[e]<<5|e;return{b:i,r:t}},xr=mr(fr,2),Er=xr.b,ir=xr.r;Er[28]=258,ir[258]=28;var zr=mr(hr,0),Wr=zr.b,gr=zr.r,ar=new M(32768);for(h=0;h<32768;++h)L=(h&43690)>>1|(h&21845)<<1,L=(L&52428)>>2|(L&13107)<<2,L=(L&61680)>>4|(L&3855)<<4,ar[h]=((L&65280)>>8|(L&255)<<8)>>1;var L,h,X=function(r,n,i){for(var e=r.length,t=0,a=new M(n);t<e;++t)r[t]&&++a[r[t]-1];var f=new M(n);for(t=1;t<n;++t)f[t]=f[t-1]+a[t-1]<<1;var l;if(i){l=new M(1<<n);var v=15-n;for(t=0;t<e;++t)if(r[t])for(var p=t<<4|r[t],o=n-r[t],w=f[r[t]-1]++<<o,S=w|(1<<o)-1;w<=S;++w)l[ar[w]>>v]=p}else for(l=new M(e),t=0;t<e;++t)r[t]&&(l[t]=ar[f[r[t]-1]++]>>15-r[t]);return l},k=new B(288);for(h=0;h<144;++h)k[h]=8;var h;for(h=144;h<256;++h)k[h]=9;var h;for(h=256;h<280;++h)k[h]=7;var h;for(h=280;h<288;++h)k[h]=8;var h,d=new B(32);for(h=0;h<32;++h)d[h]=5;var h,Gr=X(k,9,0);var Or=X(d,5,0);var Ar=function(r){return(r+7)/8|0},qr=function(r,n,i){return(n==null||n<0)&&(n=0),(i==null||i>r.length)&&(i=r.length),new B(r.subarray(n,i))};var P=function(r,n,i){i<<=n&7;var e=n/8|0;r[e]|=i,r[e+1]|=i>>8},Q=function(r,n,i){i<<=n&7;var e=n/8|0;r[e]|=i,r[e+1]|=i>>8,r[e+2]|=i>>16},er=function(r,n){for(var i=[],e=0;e<r.length;++e)r[e]&&i.push({s:e,f:r[e]});var t=i.length,a=i.slice();if(!t)return{t:Sr,l:0};if(t==1){var f=new B(i[0].s+1);return f[i[0].s]=1,{t:f,l:1}}i.sort(function(U,T){return U.f-T.f}),i.push({s:-1,f:25001});var l=i[0],v=i[1],p=0,o=1,w=2;for(i[0]={s:-1,f:l.f+v.f,l,r:v};o!=t-1;)l=i[i[p].f<i[w].f?p++:w++],v=i[p!=o&&i[p].f<i[w].f?p++:w++],i[o++]={s:-1,f:l.f+v.f,l,r:v};for(var S=a[0].s,e=1;e<t;++e)a[e].s>S&&(S=a[e].s);var m=new M(S+1),F=or(i[o-1],m,0);if(F>n){var e=0,g=0,$=F-n,N=1<<$;for(a.sort(function(T,x){return m[x.s]-m[T.s]||T.f-x.f});e<t;++e){var q=a[e].s;if(m[q]>n)g+=N-(1<<F-m[q]),m[q]=n;else break}for(g>>=$;g>0;){var R=a[e].s;m[R]<n?g-=1<<n-m[R]++-1:++e}for(;e>=0&&g;--e){var D=a[e].s;m[D]==n&&(--m[D],++g)}F=n}return{t:new B(m),l:F}},or=function(r,n,i){return r.s==-1?Math.max(or(r.l,n,i+1),or(r.r,n,i+1)):n[r.s]=i},yr=function(r){for(var n=r.length;n&&!r[--n];);for(var i=new M(++n),e=0,t=r[0],a=1,f=function(v){i[e++]=v},l=1;l<=n;++l)if(r[l]==t&&l!=n)++a;else{if(!t&&a>2){for(;a>138;a-=138)f(32754);a>2&&(f(a>10?a-11<<5|28690:a-3<<5|12305),a=0)}else if(a>3){for(f(t),--a;a>6;a-=6)f(8304);a>2&&(f(a-3<<5|8208),a=0)}for(;a--;)f(t);a=1,t=r[l]}return{c:i.subarray(0,e),n}},V=function(r,n){for(var i=0,e=0;e<n.length;++e)i+=r[e]*n[e];return i},Mr=function(r,n,i){var e=i.length,t=Ar(n+2);r[t]=e&255,r[t+1]=e>>8,r[t+2]=r[t]^255,r[t+3]=r[t+1]^255;for(var a=0;a<e;++a)r[t+a+4]=i[a];return(t+4+e)*8},wr=function(r,n,i,e,t,a,f,l,v,p,o){P(n,o++,i),++t[256];for(var w=er(t,15),S=w.t,m=w.l,F=er(a,15),g=F.t,$=F.l,N=yr(S),q=N.c,R=N.n,D=yr(g),U=D.c,T=D.n,x=new M(19),u=0;u<q.length;++u)++x[q[u]&31];for(var u=0;u<U.length;++u)++x[U[u]&31];for(var s=er(x,7),z=s.t,W=s.l,A=19;A>4&&!z[pr[A-1]];--A);var Y=p+5<<3,C=V(t,k)+V(a,d)+f,I=V(t,S)+V(a,g)+f+14+3*A+V(x,z)+2*x[16]+3*x[17]+7*x[18];if(v>=0&&Y<=C&&Y<=I)return Mr(n,o,r.subarray(v,v+p));var E,c,Z,H;if(P(n,o,1+(I<C)),o+=2,I<C){E=X(S,m,0),c=S,Z=X(g,$,0),H=g;var b=X(z,W,0);P(n,o,R-257),P(n,o+5,T-1),P(n,o+10,A-4),o+=14;for(var u=0;u<A;++u)P(n,o+3*u,z[pr[u]]);o+=3*A;for(var G=[q,U],K=0;K<2;++K)for(var j=G[K],u=0;u<j.length;++u){var O=j[u]&31;P(n,o,b[O]),o+=z[O],O>15&&(P(n,o,j[u]>>5&127),o+=j[u]>>12)}}else E=Gr,c=k,Z=Or,H=d;for(var u=0;u<l;++u){var y=e[u];if(y>255){var O=y>>18&31;Q(n,o,E[O+257]),o+=c[O+257],O>7&&(P(n,o,y>>23&31),o+=fr[O]);var J=y&31;Q(n,o,Z[J]),o+=H[J],J>3&&(Q(n,o,y>>5&8191),o+=hr[J])}else Q(n,o,E[y]),o+=c[y]}return Q(n,o,E[256]),o+c[256]},Lr=new sr([65540,131080,131088,131104,262176,1048704,1048832,2114560,2117632]),Sr=new B(0),Pr=function(r,n,i,e,t,a){var f=a.z||r.length,l=new B(e+f+5*(1+Math.ceil(f/7e3))+t),v=l.subarray(e,l.length-t),p=a.l,o=(a.r||0)&7;if(n){o&&(v[0]=a.r>>3);for(var w=Lr[n-1],S=w>>13,m=w&8191,F=(1<<i)-1,g=a.p||new M(32768),$=a.h||new M(F+1),N=Math.ceil(i/3),q=2*N,R=function(nr){return(r[nr]^r[nr+1]<<N^r[nr+2]<<q)&F},D=new sr(25e3),U=new M(288),T=new M(32),x=0,u=0,s=a.i||0,z=0,W=a.w||0,A=0;s+2<f;++s){var Y=R(s),C=s&32767,I=$[Y];if(g[C]=I,$[Y]=C,W<=s){var E=f-s;if((x>7e3||z>24576)&&(E>423||!p)){o=wr(r,v,0,D,U,T,u,z,A,s-A,o),z=x=u=0,A=s;for(var c=0;c<286;++c)U[c]=0;for(var c=0;c<30;++c)T[c]=0}var Z=2,H=0,b=m,G=C-I&32767;if(E>2&&Y==R(s-G))for(var K=Math.min(S,E)-1,j=Math.min(32767,s),O=Math.min(258,E);G<=j&&--b&&C!=I;){if(r[s+Z]==r[s+Z-G]){for(var y=0;y<O&&r[s+y]==r[s+y-G];++y);if(y>Z){if(Z=y,H=G,y>K)break;for(var J=Math.min(G,y-2),ur=0,c=0;c<J;++c){var _=s-G+c&32767,Fr=g[_],lr=_-Fr&32767;lr>ur&&(ur=lr,I=_)}}}C=I,I=g[C],G+=C-I&32767}if(H){D[z++]=268435456|ir[Z]<<18|gr[H];var vr=ir[Z]&31,cr=gr[H]&31;u+=fr[vr]+hr[cr],++U[257+vr],++T[cr],W=s+Z,++x}else D[z++]=r[s],++U[r[s]]}}for(s=Math.max(s,W);s<f;++s)D[z++]=r[s],++U[r[s]];o=wr(r,v,p,D,U,T,u,z,A,s-A,o),p||(a.r=o&7|v[o/8|0]<<3,o-=7,a.h=$,a.p=g,a.i=s,a.w=W)}else{for(var s=a.w||0;s<f+p;s+=65535){var rr=s+65535;rr>=f&&(v[o/8|0]=p,rr=f),o=Mr(v,o+1,r.subarray(s,rr))}a.i=f}return qr(l,0,e+Ar(o)+t)};var $r=function(r,n,i,e,t){if(!t&&(t={l:1},n.dictionary)){var a=n.dictionary.subarray(-32768),f=new B(a.length+r.length);f.set(a),f.set(r,a.length),r=f,t.w=a.length}return Pr(r,n.level==null?6:n.level,n.mem==null?t.l?Math.ceil(Math.max(8,Math.min(13,Math.log(r.length)))*1.5):20:12+n.mem,i,e,t)};function Ur(r,n){return $r(r,n||{},0,0)}var Hr=typeof TextDecoder<"u"&&new TextDecoder,Nr=0;try{Hr.decode(Sr,{stream:!0}),Nr=1}catch{}return Br(Rr);})();
  const deflateRawJs = (typeof __FFLATE !== 'undefined' && __FFLATE && __FFLATE.deflateSync) ? (u8 => __FFLATE.deflateSync(u8)) : null;
  const BITS = ['leftEdge', 'rightEdge', 'boostEdge', 'stabEdge', 'rollLeftEdge', 'rollRightEdge', 'flipFrontEdge', 'flipBackEdge', 'left', 'right', 'up', 'down', 'trickEdge', 'rollEdge'];
  const q100 = v => Math.round(Math.max(-1, Math.min(1, v)) * 100);
  /* Quantize an input object in place (analog stick to 1/100). Call before S.step so recorded == simulated. */
  function quant(i) { if (i.pitch != null) i.pitch = q100(i.pitch) / 100; if (i.steer != null) i.steer = q100(i.steer) / 100; return i; }
  function token(i) {
    let b = 0; BITS.forEach((k, n) => { if (i[k]) b |= 1 << n; });
    let t = String(b);
    if (i.pitch != null) t += 'p' + q100(i.pitch); if (i.steer != null) t += 's' + q100(i.steer);
    if (i.rollDir) t += 'r' + i.rollDir; if (i.flipDir) t += 'f' + i.flipDir;
    return t;
  }
  function untoken(t) {
    const m = /^(\d+)(?:p(-?\d+))?(?:s(-?\d+))?(?:r(-?\d+))?(?:f(-?\d+))?$/.exec(t), i = {}, b = +m[1];
    BITS.forEach((k, n) => { if (b & (1 << n)) i[k] = true; });
    if (m[2] != null) i.pitch = +m[2] / 100; if (m[3] != null) i.steer = +m[3] / 100; if (m[4] != null) i.rollDir = +m[4]; if (m[5] != null) i.flipDir = +m[5];
    return i;
  }
  function recorder(meta) {
    const rle = []; let ticks = 0;
    return {
      push(i) { const t = token(i); ticks++; const last = rle[rle.length - 1]; if (last && last[1] === t) last[0]++; else rle.push([1, t]); },
      data(result) { return Object.assign({ v: 1 }, meta, { ticks, rle, result }); },
    };
  }
  function inputs(data) { const out = []; for (const [n, t] of data.rle) { for (let k = 0; k < n; k++) out.push(untoken(t)); } return out; }
  const b64e = s => (typeof Buffer !== 'undefined' ? Buffer.from(s, 'utf8').toString('base64') : btoa(unescape(encodeURIComponent(s)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const b64d = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return typeof Buffer !== 'undefined' ? Buffer.from(s, 'base64').toString('utf8') : decodeURIComponent(escape(atob(s))); };
  function encode(data) { return 'CJR1.' + b64e(JSON.stringify(data)); }
  function decode(code) { code = String(code).trim(); const k = code.indexOf('CJR1.'); if (k < 0) throw new Error('not a Canyon Jump replay (expected CJR1.…)'); return JSON.parse(b64d(code.slice(k + 5).split(/\s/)[0])); }
  const NODE_ZLIB = (() => { try { return typeof process !== 'undefined' && process.versions?.node ? require('zlib') : null; } catch (e) { return null; } })();
  const bytesToB64u = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const b64uToBytes = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function streamThrough(u8, stream) { const out = new Response(new Blob([u8]).stream().pipeThrough(stream)); return new Uint8Array(await out.arrayBuffer()); }
  const lvTag = data => String(data.level || '').replace(/[^a-z0-9-]/gi, '');
  /* Compressed share code. Sync in node (zlib) and in the browser (fflate). encodeZ is async for back-compat
     but resolves immediately when a sync backend is available — we never wait on iOS CompressionStream. */
  function encodeZSync(data) {
    const json = JSON.stringify(data);
    if (NODE_ZLIB) return 'CJZ1.' + lvTag(data) + '.' + NODE_ZLIB.deflateRawSync(Buffer.from(json, 'utf8'), { level: 9 }).toString('base64url');
    if (deflateRawJs) return 'CJZ1.' + lvTag(data) + '.' + bytesToB64u(deflateRawJs(new TextEncoder().encode(json)));
    throw new Error('no sync deflate');
  }
  async function encodeZ(data) {
    try { return encodeZSync(data); } catch (e) { /* fall through */ }
    if (typeof CompressionStream === 'undefined') return encode(data);
    try {
      const raw = await Promise.race([
        streamThrough(new TextEncoder().encode(JSON.stringify(data)), new CompressionStream('deflate-raw')),
        new Promise((_, rej) => setTimeout(() => rej(new Error('deflate timeout')), 400)),
      ]);
      return 'CJZ1.' + lvTag(data) + '.' + bytesToB64u(raw);
    } catch (e) { return encode(data); }
  }
  /* Pull a replay code out of anything: a CJR1/CJZ1 code, a full share URL (…#replay=…), or text containing either. */
  function extract(s) { s = String(s).trim(); try { s = decodeURIComponent(s); } catch (e) { /* keep */ } const m = /(CJ[RZ]1\.[A-Za-z0-9_.\-]+)/.exec(s); if (!m) throw new Error('not a Canyon Jump replay (expected CJR1.… / CJZ1.… or a #replay= link)'); return m[1]; }
  function levelOf(s) { const c = extract(s); if (c.startsWith('CJZ1.')) return c.split('.')[1] || null; return decode(c).level || null; }
  function decodeZBody(c) { return c.slice(5).split('.').slice(1).join(''); }
  /* Decode either format. Sync for CJR1 (and CJZ1 in node). */
  function decodeSync(s) {
    const c = extract(s); if (c.startsWith('CJR1.')) return decode(c); if (!NODE_ZLIB) throw new Error('CJZ1 needs decodeAny() in the browser');
    const buf = Buffer.from(decodeZBody(c), 'base64url');
    // iOS Safari's CompressionStream('deflate-raw') omits the trailing empty deflate block, which makes a plain
    // inflateRawSync throw Z_BUF_ERROR. Z_SYNC_FLUSH accepts that truncated stream and still inflates a finished one.
    let raw; try { raw = NODE_ZLIB.inflateRawSync(buf, { finishFlush: NODE_ZLIB.constants.Z_SYNC_FLUSH }); }
    catch (e) { raw = NODE_ZLIB.inflateRawSync(buf); }
    return JSON.parse(raw.toString('utf8'));
  }
  async function decodeAny(s) {
    const c = extract(s); if (c.startsWith('CJR1.') || NODE_ZLIB) return decodeSync(c);
    if (typeof DecompressionStream === 'undefined') throw new Error('this browser cannot open compressed replays');
    return JSON.parse(new TextDecoder().decode(await streamThrough(b64uToBytes(decodeZBody(c)), new DecompressionStream('deflate-raw'))));
  }
  /* FNV-1a 32-bit hash of text (sim.js source + level JSON): identifies the physics a replay was recorded on. */
  function hash(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  const api = { BITS, quant, token, untoken, recorder, inputs, encode, decode, hash, encodeZ, encodeZSync, decodeAny, decodeSync, extract, levelOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.CJReplay = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
