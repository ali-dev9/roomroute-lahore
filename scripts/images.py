"""Local-only image decoder. No persistence, public binding, or arbitrary URL fetch."""
import os, io, json, warnings
from http.server import HTTPServer, BaseHTTPRequestHandler
from PIL import Image, ImageOps, UnidentifiedImageError
Image.MAX_IMAGE_PIXELS=20000000
warnings.simplefilter('error', Image.DecompressionBombWarning)
TOKEN=os.environ.get('ROOMROUTE_IMAGE_TOKEN','')
def normalize(raw):
    if not 0<len(raw)<=5242880: raise ValueError('Invalid upload size')
    with Image.open(io.BytesIO(raw)) as check:
        if check.format not in ('JPEG','PNG','WEBP') or check.width*check.height>20000000 or getattr(check,'n_frames',1)!=1: raise ValueError('Unsupported image')
        check.verify()
    with Image.open(io.BytesIO(raw)) as image:
        image.load()
        normalized=ImageOps.exif_transpose(image).convert('RGB')
        normalized.thumbnail((2000,2000))
        clean=Image.new('RGB',normalized.size); clean.paste(normalized)
        output=io.BytesIO(); clean.save(output,format='JPEG',quality=85,optimize=True)
        return output.getvalue()
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def do_POST(self):
        if not TOKEN or self.headers.get('Authorization')!='Bearer '+TOKEN or self.path!='/normalize':
            self.send_error(403); return
        try:
            length=int(self.headers.get('Content-Length','0'))
            if not 0<length<=5242880: raise ValueError('Invalid upload size')
            result=normalize(self.rfile.read(length))
            self.send_response(200); self.send_header('Content-Type','image/jpeg'); self.send_header('Content-Length',str(len(result))); self.end_headers(); self.wfile.write(result)
        except Exception:
            self.send_error(422,'Image could not be decoded safely')
if __name__=='__main__': HTTPServer(('127.0.0.1',8790),Handler).serve_forever()
