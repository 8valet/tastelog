// Decode locally, crop to the display ratio and discard original metadata.
export async function profilePhoto(file:File,kind:'avatar'|'cover'|'square'|'wide'='avatar'){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)
    throw new Error('Choose a JPG, PNG or WebP up to 8 MB.');
  const image=await createImageBitmap(file);
  try{
    const [width,height,limit]=kind==='wide'?[1600,760,340000]:kind==='cover'?[540,810,160000]:kind==='square'?[640,640,160000]:[240,240,90000];
    const side=Math.min(image.width/width,image.height/height);
    if(!side)throw new Error();
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw new Error();
    ctx.imageSmoothingQuality='high';
    ctx.fillStyle='#191919';
    ctx.fillRect(0,0,width,height);
    const w=width*side,h=height*side;
    ctx.drawImage(image,(image.width-w)/2,(image.height-h)/2,w,h,0,0,width,height);
    for(const quality of [.88,.77,.65,.52,.4,.3]){
      const photo=canvas.toDataURL('image/jpeg',quality);
      if(photo.length<=limit)return photo;
    }
    throw new Error('Choose a simpler image.');
  }finally{image.close();}
}
