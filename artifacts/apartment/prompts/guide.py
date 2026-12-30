import sys
from PIL import Image
R='artifacts/apartment/renders/';out=sys.argv[1]
for v in 'office-n office-e office-s living-n living-e living-s living-w'.split():
    im=Image.open(f'{R}raw-{v}-afternoon.png');bg=Image.new('RGB',im.size,(20,20,20));e=Image.open(f'{R}ext-afternoon.png');bg.paste(e,(0,481-520));bg.paste(im,(0,0),im)
    bg=bg.resize((1536,1024),Image.LANCZOS)
    if v=='living-e': bg=bg.point(lambda x:int(255*(x/255)**.62))
    bg.save(f'{out}/{v}-layout.png')
Image.open('code/public/desk-palms-afternoon.webp').convert('RGB').crop((560,0,1670,700)).save(out+'/desk-style.png')
