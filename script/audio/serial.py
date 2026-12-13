"""Render the Arcade radio serial from the original Suno recordings and cast.
Run with Python 3, numpy, scipy and ffmpeg. No network or provider credits.
"""
from pathlib import Path
import subprocess
import json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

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
            # Leave room for the bell and music when a mono voice is mixed
            # onto both channels. The Neptune call previously peaked over 0 dB.
            chain = ("highpass=f=220,lowpass=f=5600,acompressor=threshold=-19dB:ratio=3:attack=6:release=120,"
                     + effect + ",loudnorm=I=-18:TP=-2,volume=-3.8dB")
            ffmpeg("-i", AUDIO / "voice-raw" / source / case / "line.mp3",
                   "-af", chain, "-ar", "24000", "-ac", "1", "-b:a", "56k", folder / (name + ".mp3"))

# Edit from the same performances used in the main game. On each reel,
# open on a pickup and cut to another chorus on the beat. Two independent
# showdown takes keep a long final bout from repeating the first minute.
# name, source, beat length, downbeat, first beat, bars, return beat, bars
CUTS = [
    # Briefings stay on the original case recording, including its pickup.
    # Keep the decoded clip small enough to queue the chase alongside it.
    ("case", "investigate", .514, .080, 0, 8, 32, 8),
    ("resort", "venus", .835, .080, 0, 4, 16, 4),
    ("preview", "hub", .4025, .047, 0,  8,  128, 16),
    ("malt", "aurelia", .3527, .319, 16, 12, 256, 20),
    ("postal", "office", .4194, .191, 0, 12, 80, 16),
    ("mist", "venus", .4346, .008, 36, 12, 208, 16),
    ("clock", "aurelia-2", .3101, .037, 32, 16, 288, 20),
    ("diver", "aurelia", .3527, .319, 96, 12, 168, 20),
    ("draw", "showdown", .3054, .056, 0,  16, 76, 36),
    ("draw-2", "showdown-2", .3686, .119, 0, 12, 56, 28),
]

def arrange(name, source, beat, offset, first, bars, second, tail):
    # Tuck the edit just before the next attack, leaving its transient intact.
    duration = (bars + tail) * 4 * beat
    def clip(start, size, label):
        at = max(0, start * beat + offset - .080)
        return (f"[0:a]atrim=start={at}:duration={size*4*beat+.075},"
                f"asetpts=PTS-STARTPTS[{label}];")
    chain = (clip(first, bars, "a") + clip(second, tail, "b") +
             "[a][b]acrossfade=d=0.075:c1=qsin:c2=qsin,afade=t=in:d=0.09,"
             f"afade=t=out:st={duration-1.1}:d=1.1,loudnorm=I=-18:TP=-2:LRA=11")
    ffmpeg("-i", MUSIC / (source+".m4a"), "-filter_complex", chain,
           "-ar", str(RATE), "-ac", "2", "-b:a", "160k", "-movflags", "+faststart",
           MUSIC / ("encore-"+name+".m4a"))

# One compact sound bank. Model the short attacks, resonances, friction and
# room reflections here, away from the animation loop. Each slot is a second.
def foley():
    rng = np.random.default_rng(1958)
    t = np.arange(RATE) / RATE

    def strike(hz, decay, shift=0, bend=0):
        u = np.maximum(0, t-shift)
        phase = TAU * (u*hz + bend*.037*(1-np.exp(-u/.037)))
        return np.sin(phase) * np.exp(-u/decay) * (1-np.exp(-u*1450))

    def brush(lo, hi, decay, shift=0, attack=.002):
        u = np.maximum(0, t-shift)
        band = butter(2, [lo,hi], fs=RATE, btype="band", output="sos")
        noise = sosfilt(band, rng.normal(size=RATE))
        return noise/noise.std() * (.38*np.exp(-u/decay)) * (1-np.exp(-u/attack))

    def bell(hz, decay=.24, delay=0):
        return sum(strike(hz*r,decay/r**.65,delay)*v
                   for r,v in [(1,1),(2.01,.51),(3.95,.35),(5.43,.18),(7.27,.12)])

    def wood(hz, delay=0):
        return (strike(hz,.035,delay,150) + .56*strike(hz*2.78,.021,delay) +
                brush(640,4300,.027,delay))

    # Puffs under a train whistle start before the air column rings.
    # Each pipe catches at a slightly different pressure as the valve opens.
    def steam(hz, delay, life):
        u = np.maximum(0,t-delay)
        p = TAU*hz*(u-.0041*(1-np.exp(-u/.043))+.00047*np.sin(31*u))
        breath = brush(810,4380,.105,delay,.014)
        env = np.sin(np.pi*np.minimum(1,u/life))**.82
        return .3*breath + env*(np.sin(p)+.27*np.sin(p*2)+.085*np.sin(p*3)+.6*breath)

    # Paper shears and creases in short irregular runs, then a heavier
    # corner hits the bin. Keep the resonances well below the star’s chime.
    def rustle(delay):
        paper = np.zeros_like(t)
        for j in range(17):
            at = delay + .008*j + rng.uniform(0,.011)
            paper += brush(1120,7100,.007,at,.001)*rng.uniform(.32,1.1)
        return .72*paper + brush(420,2350,.086,delay,.027)

    def fizz():
        return sum(strike(rng.uniform(510,1250), .023, rng.uniform(.005,.26), -320)
                   for _ in range(18)) + brush(310,7100,.16)

    def chime(notes):
        return sum(bell(hz,.22,i*.106) for i,hz in enumerate(notes))

    def reed(start, end, duration, shift=0):
        u = np.clip((t-shift)/duration,0,1)
        phase = TAU*duration*(start*u + (end-start)*u*u/2)
        return (np.sin(phase)+.28*np.sin(2*phase+.45)
                +.09*np.sin(3*phase)) * np.sin(np.pi*u)**.64

    bank = {
        # A short cork and air release leaves space for the band between shots.
        "shot": .42*wood(360)+strike(186,.021,0,870)+brush(1140,6300,.019),
        "hit": wood(290)+.4*bell(1105,.048)+.7*brush(780,7800,.034),
        "jump": wood(185)+brush(450,5200,.09,.016,.031)+.48*strike(840,.087,.009,-665),
        "land": wood(149)+.66*wood(243,.038)+brush(170,1900,.056),
        "dash": brush(180,1970,.098,0,.044)+brush(1240,8000,.055,.048,.031)+.4*strike(73,.078,.01,350),
        "pop": wood(451)+.64*wood(174,.069)+.49*bell(1764,.065,.037)+.73*brush(650,7500,.078,.02,.016),
        "hurt": brush(110,4950,.14)+strike(60,.15,0,280)+.62*bell(192,.16,.018),
        "parry": chime([1046.5,1568])+brush(2800,9600,.12),
        "special": brush(80,2300,.12)+.4*brush(1200,8900,.105,.03)+.8*bell(523,.21,.055)+.54*bell(784,.26,.089),
        "phase": (brush(180,5300,.142,.0,.044)+.61*strike(84,.095,.107,153)
                  +bell(523,.18,.113)+.69*bell(784,.172,.167)+.41*bell(1046,.15,.221)),
        "scene": brush(210,2900,.12,.005,.038)+.68*wood(165,.11)+.42*wood(229,.135),
        "duel": bell(635,.29)+.87*bell(635,.21,.21)+.54*brush(1700,4400,.13),
        "won": chime([392,494,587,784,988,1175])+brush(3000,9850,.18,.5),
        "lost": chime([392,330,294,196])+strike(76,.21,.35,140),
        "toss0": wood(324)+.45*bell(1610,.074),
        "toss1": .71*wood(163)+.93*rustle(.006)+.39*strike(316,.038,.062,-150),
        "toss2": bell(1100,.15)+brush(2140,5900,.065),
        "toss3": wood(750)+wood(493,.081)+.31*bell(1220,.19),
        "toss4": strike(640,.077,0,-405)+strike(890,.069,.034,-526)+brush(850,4100,.04),
        "machine0": bell(330,.21)+strike(83,.12,0,144)+brush(1700,7800,.21),
        "machine1": (strike(125,.059,0,182)+wood(167,.012)+.56*bell(676,.103,.05)
                     +1.49*rustle(.078)+.9*rustle(.175)+.52*wood(108,.284)),
        "machine2": brush(250,2650,.23,.02,.07)+chime([1175,880,1175]),
        "machine3": sum(wood(290+(i%2)*130,i*.103) for i in range(6))+.5*bell(587,.32),
        "machine4": fizz()+brush(180,3500,.24,.076,.046),
        # One accent per signature, only on the first release in a volley.
        "accent0": (sum(strike(hz, life, .008, bend) * gain for hz,life,bend,gain in
                        [(472,.21,8,1), (774,.24,-4,.52), (1289,.15,12,.35), (1966,.19,5,.26)])
                    + brush(600,7000,.04) + .32*brush(3700,9800,.14,.06,.025)),
        "accent1": (strike(68,.115,0,159) + brush(90,540,.052) + wood(154,.014)
                    + .7*brush(970,6900,.046,.024) + .53*wood(236,.118)),
        "accent2": (brush(100,860,.15,0,.032) + brush(1310,5800,.135,.073,.055)
                    + .5*brush(380,2900,.085,.235,.027)),
        "accent3": (sum(wood(hz,at)*v for hz,at,v in
                        [(1034,0,.67), (763,.11,.59), (1034,.216,.44), (763,.318,.38)])
                    + .53*bell(886,.18,.372)),
        "accent4": (brush(85,1400,.125) + .55*brush(2200,8100,.18,.054,.033)
                    + .44*fizz() + .55*strike(145,.095,.022,170)),
        # The last round. An iron lid followed by a hiss, two rail joints
        # and a steam whistle, a hotel bell, a wound spring and a breaking wave.
        "finale0": (wood(163)+.61*bell(412,.18,.045)+brush(1900,8300,.24,.07,.05)
                    +.5*brush(420,3500,.24,.24,.084)),
        "finale1": (sum(wood(162 if i%2 else 195,i*.114) for i in range(6))
                    +sum(.39*strike(f,.32,.09,-33) for f in (523,659,784))
                    +brush(1350,5800,.21,.18,.057)),
        "finale2": (.75*bell(1320,.26)+bell(1050,.32,.16)
                    +brush(770,4200,.18,.036,.06)),
        "finale3": (sum(wood(203+i*46,.023*i**1.43) for i in range(11))
                    +.45*bell(660,.24,.59)+.54*strike(109,.11,.57,210)),
        "finale4": (brush(70,950,.32,0,.12)+brush(630,5800,.24,.18,.08)
                    +.5*fizz()+.46*strike(82,.25,.071,130)),
        "whistle": (strike(1530,.116,0,-530)+.28*strike(3020,.095,0,-610)
                    + .9*strike(1760,.12,.136,-290)+brush(1700,6400,.108,0,.017)),
        "crash": (wood(113)+.84*strike(64,.159,0,105)+brush(124,1600,.128)
                  + .8*wood(281,.075)+.70*wood(372,.114)+.36*bell(723,.12,.157)),
        # A sole scrapes along the boards or a cape cuts through the air.
        "slide": (wood(165,.12)+.7*wood(219,.166)+brush(230,4600,.24,.17,.082)
                  +.65*brush(470,2100,.22,.435,.06)+.21*strike(337,.22,.16,125)),
        "swoop": (brush(330,3500,.15,.06,.06)+.75*brush(850,6010,.21,.21,.093)
                  +.3*strike(395,.17,.09,-237)+.27*strike(278,.22,.29,295)),
        # A single preparatory sound at the start of the final wind-up.
        # The iron lid, stamp lever, valve, ratchet and ballast tank all
        # finish before the shortest warning expires.
        "windup0": (.77*bell(423,.083)+wood(175,.041)+.49*bell(847,.072,.082)
                    +brush(900,3900,.066,.102,.012)),
        "windup1": (brush(610,6390,.102,.0,.033)+.84*strike(125,.052,.011,315)
                    +.63*steam(524,.024,.243)+.31*steam(784,.041,.226)
                    +.51*wood(260,.245)),
        "windup2": (brush(210,1400,.083,.021,.032)+brush(1480,6900,.062,.103,.024)
                    +.46*strike(558,.091,.032,-180)+wood(326,.242)),
        "windup3": (sum(wood(500-i*40,i**1.19*.038)*(.82-.05*i) for i in range(6))
                    +.44*strike(224,.048,.264,72)),
        "windup4": (brush(75,1100,.105,0,.027)+.38*strike(92,.077,.032,42)
                    +sum(.46*strike(425+i*182,.031,.057*i,-254) for i in range(5))),
        # A dry sole on the road, a short metal ring on a lift.
        "heel": (.67*wood(118)+.25*wood(248,.028)+brush(110,870,.039)
                 +.47*brush(1600,4500,.019,.01)),
        "rung": (.66*wood(163)+.24*bell(802,.046)+.13*bell(1480,.028)
                 +brush(290,2800,.035,.008)),
        # Scarf catches the air, then flicks past the ear. A lift answers
        # heel contact with a damped deck resonance and a delayed spring.
        "swish": (brush(170,960,.058,0,.023)+.71*brush(510,2670,.049,.034,.021)
                  +.35*brush(1150,6900,.028,.071,.009)+.63*brush(180,840,.025,.089)),
        "metal": (.82*wood(146)+.71*strike(93,.052,.006,186)+.26*bell(509,.104,.008)
                  +.17*bell(1238,.056,.019)+.41*wood(211,.052)+brush(250,3100,.043)),
        # Short foreground signatures for each light runner entering a lane.
        "arrive0": (sum(.8*wood(190+44*(i%2),.045*i) for i in range(4))
                    +brush(110,780,.132)+.24*bell(1229,.061,.083)),
        "arrive1": (sum(wood(472+i*88,i**.76*.051) for i in range(5))
                    +brush(260,2200,.091)+.43*strike(265,.086,.16,480)),
        "arrive2": (sum(brush(155,910,.039,i*.081,.014)+.42*brush(950,4200,.028,i*.081+.016)
                        for i in range(3))+.2*bell(750,.131,.038)),
        "arrive3": (wood(135)+strike(114,.101,0,128)+.78*strike(441,.078,.053,-349)
                    +.34*bell(1205,.052,.096)),
        "arrive4": (brush(220,1750,.107,0,.013)+sum(strike(hz,.033,i*.057,-.74*hz)
                    for i,hz in enumerate([421,717,564,957]))),
        # A dry double knock leaves the last tenth of a second clear.
        "lock": (wood(703)+.5*strike(1290,.026)+.76*wood(969,.063)+.25*brush(910,2980,.028,.06)),
        # A successful interrupt has a heavy catch then an upward chord.
        "counter": (strike(87,.124,0,213)+.61*wood(176)+.5*brush(390,2900,.117,0,.005)
                    +.63*bell(659,.162,.033)+.52*bell(988,.17,.092)+.41*bell(1318,.2,.143)),
        # On the ground. Gas catching, loose parcels, a cable bell, the
        # teeth of a ratchet, and surf breaking into bubbles.
        "roll0": (brush(155,1350,.17,.013,.023)+.42*brush(920,5300,.088)+strike(84,.122,0,76)
                  +sum(.5*wood(610+i*125,.046*i+.08) for i in range(3))),
        "roll1": (strike(121,.073,.0,97)+.93*brush(140,1440,.179,.0,.013)
                  +.67*strike(675,.105,.075,177)+.43*strike(1370,.074,.083,96)
                  +.72*wood(145,.186)+.55*brush(820,3200,.078,.196,.016)),
        "roll2": (bell(784,.215)+.61*bell(1175,.16,.081)+.76*brush(340,1820,.118,.015,.030)
                  +.52*strike(327,.12,.03,-179)),
        "roll3": (sum((1-i*.054)*(.52*bell(1250+31*(i%2),.031,i**.88*.046)
                    +wood(512+60*(i%2),i**.88*.046)) for i in range(11))+strike(90,.142,0,92)),
        "roll4": (brush(96,1560,.213,.005,.035)+.69*brush(1280,6600,.163,.082,.038)
                  +sum(.44*strike(270+i*63,.04,.047*i,-138) for i in (0,1,3,4,7))),
        # Heel bites, then a cuff brushes past on the preparatory turn.
        "plant": (.74*wood(139)+.39*wood(228,.026)+.57*brush(150,785,.07,.004,.01)
                  +brush(630,3550,.055,.051,.037)+.39*brush(1720,6600,.029,.099,.016)),
        # Weight at contact, a second strike at the toe, then a short
        # detail from the costume. Always leave space for the attack cue.
        "step0": (strike(91,.067,0,73)+.68*wood(116,.008)+.47*wood(159,.044)
                  +brush(175,790,.055)+.23*brush(750,2250,.054,.037,.019)),
        "step1": (wood(219)+.51*wood(284,.036)+.43*strike(138,.054,.008,94)
                  +.57*brush(850,4770,.047,.032,.014)+.4*brush(520,1900,.027,.088)),
        "step2": (.84*wood(158)+wood(190,.043)+.49*brush(270,1740,.064,.011,.026)
                  +.25*bell(1740,.065,.051)+.18*bell(2330,.04,.055)),
        "step3": (.8*wood(137)+.65*strike(103,.044)+.72*wood(251,.055)
                  +.38*bell(971,.039,.027)+.29*bell(1280,.036,.08)),
        "step4": (strike(102,.055,.004,78)+.76*brush(175,1250,.085,.002,.009)
                  +.42*brush(970,4260,.056,.018,.013)+.5*strike(462,.034,.064,-234)),
        # Double trolley bell, ratchet engaging, then air under the runners.
        "ferry": (wood(138) + .71*wood(206,.067) + .66*bell(880,.11,.079)
                  + .56*bell(1320,.16,.176) + 1.45*brush(75,520,.35,.082,.081)
                  + .62*brush(530,2230,.22,.192,.09)
                  + .42*np.sin(TAU*(68*t+150*t*t)) * np.sin(np.pi*t)**2),
        # A short body thump followed by movement in the outfit. The
        # heavy apron, mail satchel, cape, watch and wetsuit have distinct tails.
        "brace0": (strike(104,.066,0,113)+.67*wood(184,.022)
                   +.71*brush(290,1290,.086,.032,.019)+.32*bell(1310,.087,.074)),
        "brace1": (strike(135,.047,0,142)+wood(206,.013)
                   +.83*brush(1320,5200,.042,.037)+.66*brush(740,4170,.046,.087)),
        "brace2": (strike(98,.061,0,133)+.56*wood(191,.018)
                   +.74*brush(190,1080,.098,.025,.037)+.29*bell(1976,.112,.074)),
        "brace3": (wood(122)+strike(107,.05,.004,127)+.47*wood(215,.035)
                   +.35*bell(1438,.079,.054)+.27*bell(1712,.061,.088)),
        "brace4": (strike(111,.055,0,146)+brush(90,1390,.055,.012,.017)
                   +.55*strike(526,.037,.056,-276)+.29*brush(440,3690,.06,.037)),
        # A short dry skid, a diving slap and the heel leaving the pavement.
        "skid": (brush(480,4050,.142,.003,.024)+.79*brush(96,854,.092,.113)
                 + .72*wood(175,.086)+.29*strike(638,.137,.01,-298)),
        "flop": (strike(77,.095,0,106)+.85*wood(154,.008)+.82*brush(440,5200,.032,.012)
                 +.53*brush(180,1130,.182,.033,.025)+.74*wood(121,.077)),
        "vault": (wood(213)+.56*wood(224,.041)+brush(260,2160,.168,.046,.042)
                  +.37*strike(332,.207,.074,384)),
        # Let each costume settle a beat after the boots hit the ground.
        "stomp0": (strike(71,.143,0,141)+wood(126,.021)+brush(90,1300,.13,.024)
                   +.40*bell(717,.108,.087)+.30*bell(477,.087,.135)),
        "stomp1": (wood(147)+.9*wood(192,.053)+.78*strike(92,.093,0,79)
                   +brush(550,6050,.06,.032,.018)+.72*brush(710,4200,.076,.126,.027)),
        "stomp2": (wood(136)+.85*wood(179,.034)+strike(112,.118,.019,92)
                   +brush(434,3200,.135,.061,.072)+.30*bell(1462,.125,.068)),
        "stomp3": (strike(64,.14,0,92)+wood(127,.012)+.62*brush(149,840,.082,.01)
                   +.72*wood(691,.102)+.6*wood(808,.174)+.22*bell(1103,.189,.15)),
        "stomp4": (wood(184)+.74*strike(143,.096,.01,-54)+brush(94,1950,.098,.014)
                   +.46*brush(560,4900,.12,.068,.032)+.49*strike(452,.068,.123,-207)),
        # Dry slap, a quick rising reed and a bright two-note answer.
        "reverse": (strike(81,.074,.005,271)+.94*wood(178)+brush(540,7800,.049,.008)
                    +.64*strike(288,.086,.042,804)+.38*bell(784,.19,.087)
                    +.38*bell(1175,.16,.158)+.37*brush(210,2860,.105,.055,.032)),
        # Each flyer falls with its own short pitch contour. The actual
        # contact uses a separate slot, since the distance to fall varies.
        "plunge0": (reed(944,278,.23)+.41*strike(392,.04,0,220)
                    +.29*brush(1900,5400,.067,.045,.02)),
        "plunge1": (sum(.44*wood(316-i*12,i*.022+i*i*.002) for i in range(7))
                    +.58*reed(581,136,.23)+.72*brush(210,2650,.10)),
        "plunge2": (bell(1400,.065)+.5*bell(981,.06,.047)+.52*reed(786,318,.20)
                    +.46*brush(1400,6900,.068,.068,.027)),
        "plunge3": (wood(371)+.75*reed(1174,831,.091)+.69*reed(930,359,.12,.10)
                    +.65*wood(276,.192)),
        "plunge4": (sum(strike(740-i*68,.026,i*.042,-490) for i in range(5))
                    +.85*brush(100,2100,.094)+.54*reed(414,142,.21)),
        "splat": (.84*strike(73,.037,0,100)+wood(167,.01)+brush(570,5500,.046)
                  +.48*brush(1140,4300,.044,.042,.023)),
        "double": (wood(194)+.82*wood(323,.063)+.84*bell(659,.136,.018)
                   +.79*bell(988,.158,.098)+.6*bell(1319,.21,.168)),
        # The first street uses pop. Avoid replaying the same
        # broadband crack whenever two consecutive runners are hit.
        "break1": (brush(550,9500,.061)+.91*wood(186,.012)
                   +sum(.59*brush(860,5600,.024,i,.004) for i in (.042,.066,.13))
                   +.58*strike(366,.048,.073,-228)),
        "break2": (.64*wood(151)+bell(1046,.079,.025)+.52*bell(1319,.095,.073)
                   +.64*brush(670,5900,.055)),
        "break3": (sum(wood(f,a)*v for f,a,v in [(441,0,1),(271,.033,.73),
                   (642,.08,.61),(455,.114,.4)])+.39*bell(1220,.078,.038)),
        "break4": (wood(132)+.79*strike(465,.054,.014,-348)+.74*strike(296,.062,.084,-177)
                   +.84*brush(170,2800,.081,.005,.012)),
        # Brief resonances respond to what was struck. A folded cloth
        # thump with a buckle, sprung bodywork, then the glass canopy.
        "coat": (1.34*brush(76,730,.054)+.37*strike(88,.049)
                 +.87*brush(410,6100,.009,.003)+.73*brush(115,1470,.029,.028)
                 +.17*bell(723,.035,.029)),
        "panel": (strike(132,.069)+.61*strike(272,.071,.002)
                  +.64*strike(641,.087,.005)+.22*bell(1310,.06,.019)
                  +1.34*brush(215,3350,.021)+.45*wood(158,.038)),
        "glass": (1.18*brush(440,7100,.014)+.85*wood(380,.004)
                  +sum(.67*bell(hz,.074,when) for hz,when in [
                      (1661,.006),(1147,.013),(2450,.024),(1913,.046),(1287,.071)])),
        # Accent a fresh burst. The two lighter answers trade places as
        # the glove recovers. Keep all three shorter than the firing beat.
        "spark": (wood(285)+.94*strike(156,.041,0,1380)+.35*reed(860,273,.062)
                  +brush(1380,6900,.017)+.39*wood(189,.041)),
        "snap": (strike(245,.021,0,1110)+.41*wood(419)
                 +brush(320,3120,.019,.008)+.28*strike(627,.023,.01,-330)),
        # A softer two-part shoe on the quick return, leather before heel.
        "toe": (brush(165,1200,.033)+.68*wood(165,.013)+.35*strike(98,.039,.016,71)
                +.17*bell(672,.026,.046)),
    }
    # One brief answering note per district. A shared heel and spring
    # release lead into the counter bell, rail whistle, sax, clock or bubbles.
    release = wood(178)+.61*strike(112,.046,.006,85)+.71*brush(430,2900,.047,.013)
    for district, voice in enumerate([
        .52*bell(880,.123,.036)+.61*bell(1318,.102,.091),
        .68*reed(393,686,.15,.032)+.34*reed(582,1019,.15,.038)+.51*brush(715,5200,.076,.022),
        .62*reed(260,585,.117,.014)+.41*reed(565,763,.084,.128)+.33*wood(334,.124),
        .68*wood(325,.036)+.62*wood(487,.079)+.54*bell(987,.125,.108),
        sum(.8*strike(hz,.042,i*.038+.02,-hz*.67) for i,hz in enumerate([320,524,722,970,1210]))
        +.52*brush(271,2530,.098),
    ]):
        bank[f"spring{district}"] = release + voice
    # The preparation belongs to the rival, not the shot. Short
    # responses finish just before the release, even on the faster rig.
    bank["gather0"] = (brush(460,4800,.09,0,.032)+.54*brush(96,470,.093,.06,.031)
                       +sum(strike(hz,.053,.13,7)*v for hz,v in
                            [(588,.55),(931,.47),(1439,.51),(3410,.29)]))
    bank["gather1"] = (.74*wood(209)+brush(130,1100,.082,.012,.033)
                       +.84*wood(285,.082)+.37*reed(218,613,.182,.092))
    bank["gather2"] = (.69*brush(250,920,.093,0,.037)+.76*brush(860,6510,.058,.063,.024)
                       +.89*brush(178,492,.07,.105,.025)+wood(427,.158)*.46)
    bank["gather3"] = (sum(wood(822-i*46,i*.057-i*i*.0035)*(.88-.04*i) for i in range(6))
                       +bell(1580,.046,.211)*.6+strike(210,.046,.234,180))
    bank["gather4"] = (brush(168,2700,.092,.031,.045)+.32*reed(298,851,.22,.012)
                       +sum(strike(620+i*150,.026,.048*i,-344)*.59 for i in range(5)))
    # The catch after a counter, then a heavier landing for the
    # final fall. Let the loose pieces answer the thud before the bounce.
    bank["scuff"] = (brush(170,2870,.041,.019,.007) + wood(142)
                     +.58*brush(360,1220,.058,.061,.016)+.5*wood(199,.074))
    thump = strike(60,.083,0,133)+.82*wood(124,.008)+.63*brush(96,514,.069)
    for district, sound in enumerate([
        .62*bell(643,.143,.042)+.52*bell(823,.118,.069)+.56*wood(346,.148),
        .85*wood(188,.057)+.65*wood(358,.093)+.56*wood(449,.18)+brush(310,4180,.125,.063),
        brush(162,1280,.091,.016,.022)+.86*bell(893,.243,.052)+.49*bell(1336,.104,.111),
        sum(.58*wood(hz,.022*i+.004*i*i) for i,hz in enumerate([366,771,349,550,710,490]))
        +.48*bell(1320,.119,.164),
        .72*brush(180,3900,.143,0,.011)+sum(.79*strike(hz,.028,.035*i,-hz*.72)
                for i,hz in enumerate([263,380,571,762,843,1127])),
    ]):
        bank[f"spill{district}"] = thump + sound
    # Two quiet replies to the bell. Leather creaks as the brim tips.
    # The fall has the weight of a canvas pack, then a loose buckle.
    bank["salute"] = (.49*wood(465)+brush(1400,5700,.08,.021,.022)
                     +.33*bell(1668,.083,.12)+.18*bell(2201,.06,.163))
    bank["sit"] = (strike(72,.084,0,110)+wood(132)+brush(130,660,.12)
                   +.51*wood(283,.085)+.23*bell(960,.096,.205))
    # A rising two-note celesta for the catchable star. Let the second
    # toss answer a third of a second later with each street's own foley.
    bank["tinkle"] = (.45*wood(636)+bell(1318,.074)+.63*bell(1975,.081,.056)
                      +.22*brush(2110,7700,.048,.013))
    # A glove slap, a short slide up and a coin landing in the rack.
    bank["bat"] = (wood(185)+.54*wood(470,.011)+brush(710,6230,.036)
                   +.88*reed(374,934,.094,.021)+.97*bell(1568,.17,.085)
                   +.56*bell(2349,.117,.128))
    for district in range(5):
        bank[f"pitch{district}"] = (.77*bank[f"toss{district}"] + .65*wood(118)
                                   +brush(350,1820,.046,.006,.017))
    # The two boots hit a fraction apart. A loose kitchen lid, train
    # coupling, taut canvas, clock escapement or air tank answers them.
    boots = (wood(133)+strike(82,.071,0,121)+brush(240,1710,.061)
             +.77*wood(179,.039)+.55*strike(106,.056,.042,48))
    for district, tail in enumerate([
        .47*bell(751,.122,.028)+.35*bell(1392,.096,.072)+.29*wood(445,.161),
        strike(197,.063,.016,174)+.72*wood(245,.126)+.35*bell(874,.132,.131)
        +.46*brush(540,5060,.138,.058,.033),
        .87*brush(180,2790,.135,.014,.038)+.59*reed(329,169,.158,.036),
        .58*wood(431,.082)+.5*wood(312,.156)+.42*bell(1175,.152,.218),
        brush(240,5200,.117,.035,.032)+sum(.57*strike(hz,.036,.069*i+.052,-hz*.72)
                                       for i,hz in enumerate([339,472,688])),
    ]):
        bank[f"board{district}"] = boots + tail
    # Fan catch. Split the sound around the star note with a pair of
    # diverging pitches. The short tail clears before the next volley.
    bank["scatter"] = (brush(470,5160,.078,0,.014)+.77*reed(608,1230,.156,.015)
                       +.9*reed(458,166,.201,.038)+.39*wood(396,.104))
    room = np.random.default_rng(1959).normal(size=RATE)*np.exp(-t/.055)
    room[:700] = 0
    room *= .16/np.linalg.norm(room)
    room[0] = 1
    def finish(cue):
        x = fftconvolve(cue,room)[:RATE]
        return np.tanh(1.15*x/np.max(abs(x))) * np.clip((.97-t)*12,0,1)
    pcm = np.concatenate([finish(cue) for cue in bank.values()])
    ffmpeg("-f","f32le","-ar",str(RATE),"-ac","1","-i","pipe:0","-ar","32000","-b:a","112k",
           MUSIC.parent/"foley.m4a",pcm=pcm.astype("<f4").tobytes())
    (ROOT/"client/src/generated/foley.json").write_text(
        json.dumps({name:i for i,name in enumerate(bank)},indent=2)+"\n")

if __name__ == "__main__":
    voices()
    for track in CUTS:
        arrange(*track)
    foley()
    subprocess.run(["python3", ROOT / "script/audio/manifest.py"], check=True)
