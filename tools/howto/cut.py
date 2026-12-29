"""Joins the filmed scenes, adds captions and sound, and writes the video.
   python3 tools/howto/cut.py <work folder> video/how-to-play.mp4   (needs ffmpeg and Pillow)"""
import json, subprocess, sys, pathlib
from PIL import Image, ImageDraw, ImageFont
here = pathlib.Path(__file__).resolve().parent; root = here.parent.parent
work, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); W, H, TOP, FPS = 1280, 720, 580, 30; BAR = H - TOP  # captions sit on top, clear of the player's controls
scenes = json.loads(subprocess.check_output(['node', '-e', 'console.log(JSON.stringify(require(process.argv[1]).map(({id,secs,step,text,title})=>({id,secs,step,text,title}))))', str(here / 'scenes.js')]))
fonts = work / 'fonts'
def font(name, size, weight=None):
    f = ImageFont.truetype(str(fonts / name), size)
    if weight: f.set_variation_by_axes([weight])
    return f
UI, SERIF = 'geist-latin.ttf', 'source-serif-4-latin.ttf'
def band(s):
    im = Image.new('RGB', (W, H - TOP), '#0b1410'); d = ImageDraw.Draw(im); size = 46; x = 48
    if s.get('step'):
        d.ellipse((40, 35, 110, 105), fill='#d8b24a'); d.text((75, 70), str(s['step']), font=font(UI, 42, 700), fill='#0b1410', anchor='mm'); x = 138
    while font(UI, size, 600).getlength(s['text']) > W - x - 40: size -= 1
    if s.get('title'): d.text((W / 2, 70), s['text'], font=font(UI, size, 600), fill='#f4f1e8', anchor='mm')
    else: d.text((x, 70), s['text'], font=font(UI, size, 600), fill='#f4f1e8', anchor='lm')
    print(s['id'], 'caption', size, 'px'); return im
total = sum(s['secs'] for s in scenes); out.parent.mkdir(parents=True, exist_ok=True)
enc = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', str(work / 'sound.raw'),
    '-af', f'loudnorm=I=-20:TP=-2,afade=t=in:d=0.6,afade=t=out:st={total - 1.2}:d=1.2', '-c:v', 'libx264', '-preset', 'slow', '-crf', '29', '-tune', 'animation', '-pix_fmt', 'yuv420p', '-g', '60', '-c:a', 'aac', '-b:a', '80k', '-ar', '44100', '-movflags', '+faststart', '-shortest', str(out)], stdin=subprocess.PIPE)
last = None
for k, s in enumerate(scenes):
    cap, files = band(s), sorted((work / s['id']).glob('*.jpg')); assert len(files) == round(s['secs'] * FPS), (s['id'], len(files))
    for i, f in enumerate(files):
        im = Image.new('RGB', (W, H)); im.paste(Image.open(f).resize((W, TOP), Image.LANCZOS), (0, BAR)); im.paste(cap, (0, 0))
        if s.get('title'):
            veil = Image.new('RGBA', (W, TOP), (0, 0, 0, 0)); d = ImageDraw.Draw(veil); d.rectangle((0, 0, W, TOP), fill=(11, 20, 16, 120)); d.text((W / 2, TOP / 2 - 60), 'RiverWoven', font=font(SERIF, 54), fill='#cfe4d7', anchor='mm'); d.text((W / 2, TOP / 2 + 26), s['title'], font=font(SERIF, 104), fill='#ffffff', anchor='mm')
            top = im.crop((0, BAR, W, H)).convert('RGBA'); im.paste(Image.alpha_composite(top, veil).convert('RGB'), (0, BAR))
        if last is not None and i < 9: im = Image.blend(last, im, (i + 1) / 10)  # a short dissolve between scenes
        enc.stdin.write(im.tobytes())
    last = im
    if k == 0: Image.open(files[-1]); im.save(work / 'poster.png')
enc.stdin.close(); assert enc.wait() == 0
Image.open(work / 'poster.png').resize((960, 540), Image.LANCZOS).save(out.with_suffix('.webp'), quality=80)
print('wrote', out, round(out.stat().st_size / 1e6, 2), 'MB', total, 's')
