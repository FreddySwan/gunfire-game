"""Music and bells of the New Year map, made from nothing but sines and noise: Shchedryk (Mykola Leontovych, 1916) and Jingle Bells
(James Lord Pierpont, 1857), both in the public domain. Writes into the game's resources. Needs numpy and ffmpeg."""
import json, subprocess, wave
from pathlib import Path
import numpy as np

OUT = Path(__file__).resolve().parents[1] / 'Assets/Resources/Baked'
RATE = 32000
RNG = np.random.default_rng(7)
STEP = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def hz(n):
    k = STEP[n[0]] + (1 if '#' in n else -1 if 'b' in n[1:] else 0) + 12 * int(n[-1])
    return 440 * 2 ** ((k - 57) / 12)


def tone(f, secs, parts, fall, rise=0.003):
    t = np.arange(int(secs * RATE)) / RATE
    a = sum(v * np.sin(2 * np.pi * f * r * t + RNG.random() * 6) * np.exp(-t * d / fall) for r, v, d in parts if f * r < 14000)
    a *= np.minimum(1, t / rise)
    a[-400:] *= np.linspace(1, 0, 400)
    return a


CHIME = [(1, 1, 1), (2, 0.32, 1.7), (3.01, 0.18, 3), (5.4, 0.1, 6), (8.9, 0.04, 10)]
PLUCK = [(1, 1, 1), (2, 0.5, 1.5), (3, 0.25, 2.4), (4, 0.12, 3.5)]
chime = lambda f: tone(f, 2.4, CHIME, 0.75)
pluck = lambda f: tone(f, 1.4, PLUCK, 0.42, 0.006)


def pad(f, secs):
    t = np.arange(int((secs + 0.5) * RATE)) / RATE
    a = sum(v * np.sin(2 * np.pi * f * k * d * t + RNG.random() * 6) for k, v in ((1, 1), (2, 0.35), (3, 0.14)) for d in (0.997, 1, 1.0035))
    return a * np.minimum(1, t / 0.35) * np.minimum(1, (secs + 0.5 - t) / 0.5) / 3


def sleigh(loud=1.0, secs=0.3):
    """A handful of small bells shaken once."""
    t = np.arange(int(secs * RATE)) / RATE
    a = np.zeros(len(t))
    for _ in range(14):
        f, at = RNG.uniform(4200, 11500), RNG.uniform(0, 0.035)
        late = np.maximum(0, t - at)
        a += (t >= at) * np.sin(2 * np.pi * f * late) * np.exp(-late * RNG.uniform(14, 34)) * RNG.uniform(0.3, 1)
    return a * loud / 6


CHORD = {'Gm': 'G3 Bb3 D4', 'F': 'F3 A3 D4', 'Eb': 'G3 Bb3 Eb4', 'D': 'F#3 A3 D4', 'Cm': 'G3 C4 Eb4', 'G': 'G3 B3 D4', 'C': 'G3 C4 E4', 'A': 'G3 A3 C#4', 'D7': 'F#3 C4 D4', 'Bb': 'F3 Bb3 D4'}
BASS = {'Gm': 'G2', 'F': 'F2', 'Eb': 'Eb2', 'D': 'D2', 'Cm': 'C2', 'G': 'G2', 'C': 'C2', 'A': 'A2', 'D7': 'D2', 'Bb': 'Bb2'}

# Parts: beats in a bar, beats a minute, chords by bar, voices of notes with lengths in beats
bell = lambda a, b, c: f'{a}:1 {b}:.5 {a}:.5 {c}:1 '
low, high = bell('Bb4', 'A4', 'G4'), bell('D5', 'C5', 'Bb4')
top = bell('Bb5', 'A5', 'G5')
run = 'D4:.5 E4:.5 F#4:.5 G4:.5 A4:.5 F#4:.5 G4:.5 A4:.5 Bb4:.5 C5:.5 D5:.5 Bb4:.5 '
SHCHEDRYK = (3, 172, 'Gm F Eb D ' * 2 + 'Gm F Eb Bb ' + 'Cm Gm Cm D ' + 'Gm F Eb D ' + 'D Gm D Gm ' + 'Gm F Eb D Gm Gm Gm Gm',
             [low * 8 + high * 4 + bell('Eb5', 'D5', 'C5') + high + bell('Eb5', 'D5', 'C5') + bell('D5', 'C5', 'A4') + top * 4 + run * 2 + top * 4 + low * 4,
              'R:12 ' + bell('G4', 'F#4', 'D4') * 4 + bell('Bb4', 'A4', 'G4') * 4 + 'R:12 ' + low * 4])
VERSE = 'D4:1 B4:1 A4:1 G4:1 D4:3 D4:.5 D4:.5 D4:1 B4:1 A4:1 G4:1 E4:4 E4:1 C5:1 B4:1 A4:1 F#4:4 D5:1 D5:1 C5:1 A4:1 B4:4 ' \
        'D4:1 B4:1 A4:1 G4:1 D4:4 D4:1 B4:1 A4:1 G4:1 E4:3 E4:1 E4:1 C5:1 B4:1 A4:1 D5:1 D5:1 D5:1 D5:1 E5:1 D5:1 C5:1 A4:1 G4:2 D5:2 '
HALF = 'B4:1 B4:1 B4:2 B4:1 B4:1 B4:2 B4:1 D5:1 G4:1.5 A4:.5 B4:4 C5:1 C5:1 C5:1.5 C5:.5 C5:1 B4:1 B4:1 B4:.5 B4:.5 '
CHORUS = HALF + 'B4:1 A4:1 A4:1 B4:1 A4:2 D5:2 ' + HALF + 'D5:1 D5:1 C5:1 A4:1 G4:4 '
JINGLE = (4, 184, 'G G G C C D7 D7 G ' * 2 + 'G G G G C G A D7 G G G G C G D7 G', [VERSE + CHORUS])


def song():
    pieces, long = [SHCHEDRYK, JINGLE], 0
    for beats, bpm, chords, _ in pieces: long += len(chords.split()) * beats * 60 / bpm
    size = int(long * RATE)
    dry, wet = np.zeros((2, size)), np.zeros((2, size))

    def put(a, at, loud, side=0.0, room=0.4):
        # What rings past the end goes on at the beginning, so that the loop has no seam
        ix = (int(at * RATE) + np.arange(len(a))) % size
        for ear, k in ((0, 1 - max(0, side)), (1, 1 + min(0, side))):
            np.add.at(dry[ear], ix, a * loud * k)
            np.add.at(wet[ear], ix, a * loud * k * room)

    start = 0.0
    for n, (beats, bpm, chords, voices) in enumerate(pieces):
        beat = 60 / bpm
        chords = chords.split()
        for k, voice in enumerate(voices):
            at = 0.0
            for q in voice.split():
                name, d = q.split(':')
                if name != 'R':
                    f, loud = hz(name), (0.30 if k == 0 else 0.17) * (1.08 if at % beats == 0 else 0.92)
                    put(chime(f * 2), start + at * beat + RNG.uniform(0, 0.006), loud * 0.55, 0.25 - k * 0.6)
                    put(chime(f), start + at * beat, loud, -0.15 + k * 0.5)
                at += float(d)
            assert abs(at - len(chords) * beats) < 1e-6 or k, (n, k, at, len(chords) * beats)
        for b, c in enumerate(chords):
            at = start + b * beats * beat
            calm = n == 0 and b < 4
            for m, note in enumerate(CHORD[c].split()):
                put(pad(hz(note), beats * beat), at, 0.045, (m - 1) * 0.5, 0.5)
                if not calm:
                    for j in range(1, beats): put(pluck(hz(note) * 2), at + (j + (0.02 * m)) * beat, 0.035, (m - 1) * 0.6)
            put(pluck(hz(BASS[c])), at, 0.30, 0, 0.12)
            if n == 1: put(pluck(hz(BASS[c]) * (1.5 if b % 2 else 1)), at + 2 * beat, 0.22, 0, 0.12)
            if calm: continue
            for j in range(beats * 2):
                loud = 0.10 if j % 2 == 0 else 0.055
                if n == 0: loud *= 0.5 if b < 8 else 0.8
                put(sleigh(), at + j * beat / 2, loud, 0.35)
        start += len(chords) * beats * beat
    # A room of soft noise that dies away
    t = np.arange(int(2.2 * RATE)) / RATE
    for ear in range(2):
        echo = np.zeros(size)
        noise = RNG.normal(size=len(t)) * np.exp(-t * 3.1) * np.minimum(1, t / 0.012)
        noise = np.convolve(noise, np.ones(5) / 5, 'same')
        echo[:len(t)] = noise / np.sqrt((noise ** 2).sum())
        dry[ear] += np.fft.irfft(np.fft.rfft(wet[ear]) * np.fft.rfft(echo), size) * 0.85
    out = np.tanh(dry / np.percentile(np.abs(dry), 99.7) * 0.7)
    return out / np.abs(out).max() * 0.8, long


def save(name, a):
    with wave.open(str(name), 'wb') as w:
        w.setnchannels(a.ndim), w.setsampwidth(2), w.setframerate(RATE)
        w.writeframes((np.clip(a.T, -1, 1) * 32767).astype(np.int16).tobytes())


def main():
    a, long = song()
    save('/tmp/yule.wav', a)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/yule.wav', '-c:a', 'libvorbis', '-q:a', '3', OUT / 'music_yule.ogg'], check=True)
    # Bells that ring where somebody hides
    for n in range(3):
        b = np.zeros(int(1.3 * RATE))
        for k, at in enumerate((0, 0.13, 0.26, 0.42)):
            s = sleigh(1 - k * 0.12, 0.5)
            b[int(at * RATE):int(at * RATE) + len(s)] += s
        for k, f in enumerate((hz('G5'), hz('D6'))):
            c = tone(f * 2 ** (n / 12), 1.1, CHIME, 0.35)
            at = int(k * 0.13 * RATE)
            b[at:at + len(c)] += c * 0.3
        save(OUT / f'sound/jingle_{n}.wav', b / np.abs(b).max() * 0.6)
    table = json.loads((OUT / 'sounds.json').read_text())
    table['jingle'] = 3
    (OUT / 'sounds.json').write_text(json.dumps(table))
    print('yule', round(long, 1), 's', (OUT / 'music_yule.ogg').stat().st_size // 1024, 'KB')


if __name__ == '__main__': main()
