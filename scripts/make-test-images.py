from PIL import Image, ImageDraw
from pathlib import Path
target=Path(__file__).resolve().parent.parent/'.local/test-images'
target.mkdir(parents=True,exist_ok=True)
for i,name in enumerate(['cover','room','shared_area']):
    image=Image.new('RGB',(500,320),['#dedbd1','#dae4e7','#e1d9e9'][i])
    draw=ImageDraw.Draw(image);draw.rectangle((15,15,485,305),outline='#687383',width=2)
    draw.text((35,120),'SYNTHETIC LOCAL TEST IMAGE',fill='#13243e')
    draw.text((35,150),'NOT A PROPERTY PHOTOGRAPH',fill='#13243e')
    draw.text((35,180),name,fill='#13243e')
    exif=Image.Exif();exif[270]='Synthetic test metadata to remove'
    image.save(target/(name+'.jpg'),exif=exif,quality=85)
Image.new('RGB',(10,10),'white').save(target/'valid.png')
print('Created labelled synthetic test images in .local/test-images (not public assets).')
