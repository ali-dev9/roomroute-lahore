// Header inspection before any decoder allocation; full decode occurs in the adapter.
export function imageInfo(b:Uint8Array){
 const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);let width=0,height=0,mime='';
 const ascii=(i:number,n:number)=>String.fromCharCode(...b.slice(i,i+n));
 if(b.length>=24&&b[0]===137&&ascii(1,7)==='PNG\r\n\x1a\n'&&ascii(12,4)==='IHDR'){mime='image/png';width=dv.getUint32(16);height=dv.getUint32(20);}
 else if(b.length>=12&&b[0]===255&&b[1]===216&&b[2]===255){
  mime='image/jpeg';let i=2;
  while(i+8<b.length){if(b[i++]!==255)throw Error('Invalid JPEG segment');while(b[i]===255)i++;const m=b[i++];if(m===217||m===218)break;if(m===1||(m>=208&&m<=215))continue;const size=dv.getUint16(i);if(size<2||i+size>b.length)throw Error('Truncated JPEG');if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(m)){height=dv.getUint16(i+3);width=dv.getUint16(i+5);break;}i+=size;}
 }else if(b.length>=30&&ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP'){
  mime='image/webp';const type=ascii(12,4);
  if(type==='VP8X'){if(b[20]&2)throw Error('Animated images are not supported');width=1+b[24]+(b[25]<<8)+(b[26]<<16);height=1+b[27]+(b[28]<<8)+(b[29]<<16);}
  else if(type==='VP8 '&&b[23]===157&&b[24]===1&&b[25]===42){width=dv.getUint16(26,true)&16383;height=dv.getUint16(28,true)&16383;}
  else if(type==='VP8L'&&b[20]===47){const bits=dv.getUint32(21,true);width=(bits&16383)+1;height=((bits>>>14)&16383)+1;}
 }
 if(!mime||!width||!height||width*height>20000000||width>12000||height>12000)throw Error('Use a valid JPEG, PNG or WebP, up to 20 megapixels');
 if(b.length>5242880)throw Error('Image exceeds 5 MiB');
 return {width,height,mime};
}
