"""Generate the FOI mnemonics narration from cfi-study/foi/mnemonics.json.

Outputs (all under cfi-study/foi/audio/):
  m/<mnemonic-id>.mp3   one short clip per mnemonic (played from cards / mind map)
  task-<a..f>.mp3       a "quiz yourself" track per ACS task: each mnemonic is
                        announced, a pause lets you recall it, then it's revealed
  samples/<voice>.mp3   short demos of alternative voices

Needs: pip install edge-tts, and ffmpeg on PATH.
Usage: python scripts/foi_audio.py [--voice en-US-AvaMultilingualNeural] [--rate +8%] [--samples]
"""
import argparse, asyncio, json, os, subprocess, sys, tempfile

import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'cfi-study', 'foi', 'mnemonics.json')
OUT = os.path.join(ROOT, 'cfi-study', 'foi', 'audio')

# How to *say* each acronym. Anything not listed is spelled letter by letter.
SAY = {
    'PS BECS': 'P. S. Becks', 'DR DR FCPR': 'Doctor, Doctor. F. C. P. R.', 'WIPAA': 'Whip-ah',
    'PRE SIM': 'Pre-sim', 'G-STEP': 'G-step', 'REEPIR': 'Reaper', 'MUC': 'Muck', 'CAP': 'Cap',
    'RUAC': 'Roo-ack', 'OIPH': 'O. I. P. H.', 'PEAM': 'Peam', 'HIC': 'Hick', 'DR CULT': 'Doctor Cult',
    'MR LAMP': 'Mister Lamp', 'PAMS': 'Pams', 'AMO': 'Ammo', 'IBFIT': 'I. B. Fit', 'HICS RR': 'Hicks, R. R.',
    'EDLIE': 'Ed Lee', 'FAST COCO': 'Fast Coco', 'DR COVU': 'Doctor Co-voo', "4 R's": 'the four Rs',
    'AB CAP': 'A. B. Cap', 'POT BIT': 'Pot Bit', 'HEMPSS': 'Hemps', 'MACKBAG': 'Mack Bag',
    'PEEP PASS': 'Peep Pass', 'SAD PP': 'Sad, P. P.', "3 P's": 'the three Ps', 'DECIDE': 'DECIDE',
    'PAVE': 'PAVE', 'IMSAFE': "I'm safe", '5-P': 'the five Ps', 'CARE': 'CARE', 'FRAT': 'Frat',
    'TEAM': 'TEAM', 'PORI': 'Pory', 'AMIIR': 'Ah-meer', 'COILE': 'Coil-ee', 'ARVOI': 'Ar-voy',
}
NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
OPENERS = ['Next up', 'Here we go', 'Alright', 'Ooh, this one', 'Lock this in', 'Okay, ready?', 'Stay with me']
CHALLENGE = ['Try to name all {n} before I do.', 'Can you say all {n}? Go!', '{n} items. Say them out loud.',
             'Quick, rattle off all {n}.', 'Your turn. {n} of them.']
SAMPLE_VOICES = ['en-US-AndrewMultilingualNeural', 'en-US-BrianMultilingualNeural', 'en-US-EmmaMultilingualNeural',
                 'en-US-AvaMultilingualNeural']


def say(acr):
    return SAY.get(acr) or '. '.join(c for c in acr if c.isalnum()) + '.'


def clean(term):
    return term.replace('(', '').replace(')', '').replace('/', ' or ')


def reveal_text(m):
    lines = [f"{m['name']}. {say(m['acronym'])}."]
    for letter, term in m['items']:
        lines.append(f"{letter}: {clean(term)}.")
    lines.append(f"That's {say(m['acronym'])}.")
    return ' '.join(lines)


def challenge_text(m, i):
    n = len(m['items'])
    return f"{OPENERS[i % len(OPENERS)]}: {m['name']}. {say(m['acronym'])}. " + \
        CHALLENGE[i % len(CHALLENGE)].format(n=NUM[n] if n < len(NUM) else n)


async def tts(text, path, voice, rate, sem):
    async with sem:
        for attempt in range(4):
            try:
                await edge_tts.Communicate(text, voice, rate=rate).save(path)
                return
            except Exception as e:  # transient websocket errors
                if attempt == 3:
                    raise
                print('  retry', os.path.basename(path), e, file=sys.stderr)
                await asyncio.sleep(2 + attempt * 3)


def concat(parts, out):
    """Join mp3 clips and silences ('silence:<sec>') into one mono 64 kbps mp3."""
    args, filters = [], []
    for p in parts:
        if p.startswith('silence:'):
            args += ['-f', 'lavfi', '-t', p.split(':')[1], '-i', 'anullsrc=r=24000:cl=mono']
        else:
            args += ['-i', p]
    for i in range(len(parts)):
        filters.append(f'[{i}:a]aresample=24000,aformat=channel_layouts=mono[a{i}]')
    graph = ';'.join(filters) + ';' + ''.join(f'[a{i}]' for i in range(len(parts))) + f'concat=n={len(parts)}:v=0:a=1[out]'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', graph, '-map', '[out]',
                    '-ac', '1', '-b:a', '64k', out], check=True)


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--voice', default='en-US-AvaMultilingualNeural')
    ap.add_argument('--rate', default='+8%')
    ap.add_argument('--samples', action='store_true', help='also render short demos of other voices')
    a = ap.parse_args()

    data = json.load(open(DATA, encoding='utf-8'))
    os.makedirs(os.path.join(OUT, 'm'), exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='foi_')
    sem = asyncio.Semaphore(4)
    jobs, idx = [], 0
    for t in data['tasks']:
        jobs.append(tts(f"Fundamentals of Instructing. Task {t['code']}: {t['name']}. "
                        f"{len(t['mnemonics'])} mnemonics. I'll name each one, you try to recall it in the pause, "
                        f"then I'll reveal it. Let's go!", os.path.join(tmp, f"intro-{t['id']}.mp3"), a.voice, a.rate, sem))
        jobs.append(tts(f"That's a wrap on Task {t['code']}. Nice work. Run it again tomorrow and watch it stick.",
                        os.path.join(tmp, f"outro-{t['id']}.mp3"), a.voice, a.rate, sem))
        for m in t['mnemonics']:
            jobs.append(tts(reveal_text(m), os.path.join(OUT, 'm', m['id'] + '.mp3'), a.voice, a.rate, sem))
            jobs.append(tts(challenge_text(m, idx), os.path.join(tmp, f"ch-{m['id']}.mp3"), a.voice, a.rate, sem))
            idx += 1
    if a.samples:
        os.makedirs(os.path.join(OUT, 'samples'), exist_ok=True)
        demo = data['tasks'][0]['mnemonics'][0]
        for v in SAMPLE_VOICES:
            name = v.split('-')[2].replace('MultilingualNeural', '').lower()
            jobs.append(tts("Hey! Let's crush the Fundamentals of Instructing. " + reveal_text(demo),
                            os.path.join(OUT, 'samples', name + '.mp3'), v, a.rate, sem))
    print(f'Synthesizing {len(jobs)} clips with {a.voice} ({a.rate})...')
    await asyncio.gather(*jobs)

    for t in data['tasks']:
        parts = [os.path.join(tmp, f"intro-{t['id']}.mp3"), 'silence:0.8']
        for m in t['mnemonics']:
            pause = min(2.5 + 0.7 * len(m['items']), 7)
            parts += [os.path.join(tmp, f"ch-{m['id']}.mp3"), f'silence:{pause:.1f}',
                      os.path.join(OUT, 'm', m['id'] + '.mp3'), 'silence:1.2']
        parts.append(os.path.join(tmp, f"outro-{t['id']}.mp3"))
        concat(parts, os.path.join(OUT, f"task-{t['id']}.mp3"))
        print('  built task-' + t['id'] + '.mp3')
    print('Done.')


if __name__ == '__main__':
    asyncio.run(main())
