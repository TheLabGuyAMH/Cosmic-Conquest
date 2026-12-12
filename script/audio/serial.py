"""Render the Arcade radio serial from the project's cast and this original score.
Run with Python 3, numpy, scipy and ffmpeg. No network or provider credits.
"""
from pathlib import Path
import subprocess
import numpy as np
from scipy.signal import butter, sosfilt

ROOT = Path(__file__).resolve().parents[2]
AUDIO = ROOT / "audio"
MUSIC = ROOT / "client/public/audio/music"
RATE = 44100
TAU = 2 * np.pi

def ffmpeg(*args, pcm=None):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], input=pcm, check=True)

def voices():
    # A short slap echo and a band-limited second voice like an arena PA.
    for line in sorted((AUDIO / "voice-raw/taunt").glob("*/line.mp3")):
        case = line.parent.name
        folder = AUDIO / "voice/arcade" / case
        folder.mkdir(parents=True, exist_ok=True)
        for source, name, effect in [
            ("taunt", "call", "aecho=0.86:0.84:74|127:0.22|0.09"),
            ("outro", "wrap", "equalizer=f=1650:t=q:w=1.3:g=2"),
        ]:
            chain = ("highpass=f=220,lowpass=f=5600,acompressor=threshold=-19dB:ratio=3:attack=6:release=120,"
                     + effect + ",loudnorm=I=-18:TP=-2")
            ffmpeg("-i", AUDIO / "voice-raw" / source / case / "line.mp3",
                   "-af", chain, "-ar", "24000", "-ac", "1", "-b:a", "56k", folder / (name + ".mp3"))

# Six arrangements. Each row gives a tonic, tempo, the eight-bar changes and
# the syncopated call and response. Pitches are semitones above the tonic.
CHARTS = [
    ("malt", 41, 164, [0, 5, 0, 0, 5, 5, 0, 7], [4,7,9,12,9,7,4,2, 0,2,4,7,10,9,7,4]),
    ("postal", 38, 156, [0,0,5,0,7,5,0,7], [7,4,0,4,7,10,9,4, 0,7,12,9,7,4,2,0]),
    ("mist", 39, 150, [0,9,2,7,0,5,2,7], [12,9,7,4,2,4,7,9, 10,9,7,2,4,7,4,0]),
    ("clock", 36, 172, [0,0,5,8,0,9,2,7], [0,7,4,10,9,4,7,2, 4,10,7,12,9,7,2,0]),
    ("diver", 40, 160, [0,5,7,5,0,9,2,7], [12,10,9,7,4,7,9,2, 9,7,4,2,0,4,7,4]),
    ("draw", 38, 182, [0,0,3,5,0,8,7,7], [0,3,7,10,12,10,7,3, 0,7,6,5,3,0,3,7]),
]

def score(index, name, key, bpm, roots, riff):
    rng = np.random.default_rng(index + 1957)
    beat = 60 / bpm
    bars = 32 if name == "draw" else 24
    mix = np.zeros(round(RATE * bars * 4 * beat))
    def add(offset, length, instrument, note, volume):
        start = round(offset * RATE * beat)
        dur = length * beat
        t = np.arange(round(dur * RATE)) / RATE
        freq = 440 * 2 ** ((note - 69) / 12)
        p = TAU * freq * t
        env = np.clip(np.minimum(t / .006, (dur - t) / .03), 0, 1)
        if instrument == "bass":
            v = (np.sin(p) + .48*np.sin(2*p) + .19*np.sin(3*p)) * np.exp(-4*t)
            v += .17*rng.normal(size=t.size)*np.exp(-110*t)
        elif instrument == "brush":
            noise = sosfilt(butter(2, 4200, "highpass", fs=RATE, output="sos"), rng.normal(size=t.size))
            v = noise * (np.exp(-17*t) + .13*np.exp(-6*t))
        elif instrument == "kick":
            v = np.sin(345*t - 3*np.exp(-90*t)) * np.exp(-19*t)
        elif instrument == "vibes":
            v = (np.sin(p) + .29*np.sin(4.01*p)*np.exp(-11*t)) * (1+.13*np.sin(34*t))*np.exp(-3.1*t)
        elif instrument == "brass":
            p += freq * .004 * np.exp(-42*t) + .08 * np.sin(33*t)
            v = np.tanh(1.7*np.sin(p) + .69*np.sin(2*p) + .31*np.sin(3*p) + .17*np.sin(5*p))
            v *= np.minimum(t/.035, 1) * np.exp(-2.4*t)
        else:  # theremin, a sliding pickup and hand vibrato
            p += .012 * freq * np.exp(-21*t) + .31*np.sin(32*t)
            v = (np.sin(p)+.13*np.sin(2*p)) * np.minimum(t/.065, 1)
        # Wrap the last note's natural tail into the first bar.
        np.add.at(mix, (start + np.arange(t.size)) % mix.size, v*env*volume)

    for bar in range(bars):
        at = 4 * bar
        root = key + roots[bar % 8]
        third = 3 if index == 5 else 4
        for i, pitch in enumerate([0, third, 7, 9 if bar % 2 else 6]):
            add(at+i, .92, "bass", root + pitch, .33)
            add(at+i, .63, "brush", 0, .09 if i%2 else .05)
            if i%2:
                add(at+i+.66, .29, "brush", 0, .078)
            else:
                add(at+i, .64, "kick", 0, .18)
        for off in ([.66, 2, 3.65] if bar%2 else [1, 2.65]):
            for pitch in [third, 10, 14]:
                add(at+off, .49, "brass" if bar%4==3 else "vibes", root+12+pitch, .068)
        if bar % 8 == 7:
            for off in range(6):
                add(at+2+off/3, .34, "brush", 0, .08+.014*off)
        part = bar//8
        lead = ["vibes","brass","theremin","vibes","theremin","brass"][index]
        if part == 1:
            lead = "vibes" if lead != "vibes" else "brass"
        offsets = [0,.66,1.65,2,3] if bar%2==0 else [.66,1,2.66]
        if part == 2:
            offsets = [0,1.66,2] if bar%2==0 else [0,1.66,2,2.66,3]
        for n, off in enumerate(offsets):
            pos = (bar%2*5 + (bar//2%2)*8 + n + part*2) % 16
            dur = (offsets+[3.95])[n+1]-off
            add(at+off, dur*.86, lead, root+24+riff[pos], .2 if lead=="vibes" else .145)
            if part >= 2 and n == 0:
                add(at+off, .78, "brass", root+12+riff[pos], .09)
    mix = np.tanh(mix + .13*np.roll(mix, 3561) + .07*np.roll(mix, 6123))
    ffmpeg("-f","f32le","-ar",str(RATE),"-ac","1","-i","pipe:0","-af",
           "highpass=f=50,lowpass=f=8500,loudnorm=I=-18:TP=-2:LRA=9",
           "-ar",str(RATE),"-b:a","128k","-movflags","+faststart", MUSIC / ("serial-"+name+".m4a"),
           pcm=mix.astype("<f4").tobytes())

if __name__ == "__main__":
    voices()
    for n, chart in enumerate(CHARTS):
        score(n, *chart)
    subprocess.run(["python3", ROOT / "script/audio/manifest.py"], check=True)
