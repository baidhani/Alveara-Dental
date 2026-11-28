"""
ALV-N027 (U-047, N27-S1-04, Amendment A1 R02): checks the two frozen word lists for Adjective-Noun-NNN temporary passwords (e.g. Quiet-Harbor-427).

The lists are the source of truth and are maintained by hand:
  src/Alveara.Api/Architecture/Identity/TemporaryPasswordAdjectives.v1.txt   (256 words)
  src/Alveara.Api/Architecture/Identity/TemporaryPasswordNouns.v1.txt        (1,024 words)
They are never regenerated. A change to either list is a new version (v2), reviewed by a person and approved by the owner.

What this script PROVES (mechanical rules, also pinned by the .NET test):
  1. sizes: exactly 256 adjectives and 1,024 nouns;
  2. characters: a-z only, lowercase, one word per line, LF line endings, sorted, no duplicates;
  3. length: adjectives 4 to 6 letters, nouns 4 to 7 letters (so a password is 13 to 18 characters);
  4. no word appears in both lists;
  5. no word in either list is a prefix of another word in either list;
  6. no confusable pair within a list: same length, one differing letter, and the two letters sound alike over the phone (CONFUSABLE below);
  7. no word is in the fixed sets below (HOMOPHONES, BLOCKED, HARD_TO_SPELL, REJECTED_IN_REVIEW);
  8. the SHA-256 of each file, printed so it can be compared with the hash recorded in the approved amendment.

What it does NOT prove (human-reviewed rules, checked by the agent and the owner word by word on 2026-11-27):
  - that each adjective is a familiar describing word and each noun an ordinary, concrete, very common thing;
  - pronunciation, absence of silent letters and ease of spelling when heard, beyond the fixed sets;
  - that no word is offensive, sensitive or medical, beyond the fixed sets.
The fixed sets only record words already rejected; they are not a complete dictionary of bad words. The output is promised to be a
grammatical adjective-noun phrase made of familiar spoken words, not that every pairing is natural.

Usage: python scripts/dev/CheckTemporaryPasswordWords.py      (exit code 0 = every mechanical rule passes)
"""
import hashlib
import sys
from pathlib import Path

# 2. Homophones (and near-homophones) of other English words: these may be misheard or mistyped when read over the phone.
HOMOPHONES = set("""
bear bare sail sale pair pear road rode mail male hair hare tail tale flour flower knight night plain plane meat meet week weak rain reign right write piece peace wood would
beach beech steal steel berry bury cell sell deer dear fair fare grate great heal heel hole whole horse hoarse made maid pail pale pole poll rose rows sight site soul sole
stair stare suite sweet tide tied vain vein waist waste wait weight ware wear wine whine yolk yoke board bored cord chord creek creak idle idol mist root route scene seen
bean brake break cheap clause claws gate gait guest hall haul herd heard lane leak leek loan lone mane main manor manner medal meddle metal mettle moose mousse pain pane
peak peek plum plumb praise prince real reel ring roll role sore soar steak stake throne toad vale veil whale wail knot lead bolder boulder colonel kernel flue flew
ceiling sealing hymn hymnal mussel muscle martin carol carrel council counsel desert dessert lessen lesson missed naval navel pedal peddle petal profit prophet
lumber lumbar idle cereal serial hanger hangar knight martin roomer rumor seller cellar sundae sunday aisle isle sweet mantle mantel tern turn pistol pistil
""".split())

# 3. Offensive, demeaning or medical terms, and words too close to them.
BLOCKED = set("""
bigot midget ogre pagan vermin zealot pope bloke hippie gamble casino pistol rifle dagger zealot savage nurse pill fever virus kidney retina pupil molar sinew muscle
heart blood bone skin lung nerve tooth gums ache rash scar wound cure drug cough sick dose remedy pauper madam damsel tipsy whimsy pamper ghost goblin witch voodoo
lawyer sermon gospel mosque chapel temple parish holy pedant irony satire heist bandit rogue rascal vermin hiccup knuckle colonel brandy grim deadly death grave tomb
coffin funeral bullet sword knife spear lasso javelin pulse tonic elixir fungus native tribe turban nation kimono chest mole fist muddy spotty
""".split())

# 3a. Silent letters, foreign spellings, or a competing spelling: hard to write down correctly from a phone call.
HARD_TO_SPELL = set("""
genre fjord gnome knob knack knoll kudos yacht rhyme rhino wharf quiche sachet chalet bouquet beret ascot debut cello schema gauge plaid guava llama aisle
hummus kebab donut yogurt tire chili cafe shoe fort wheel omelet pajama nougat fondue chorus cymbal scenic scone wasabi biscuit gnaw ghost lichen tsunami
""".split())

# 3b. Rejected in review (AMENDMENT-A1-R01 examples, and the 43 adjectives the owner struck on 2026-11-27): never to return.
REJECTED_IN_REVIEW = set("""
ardent argue bland ever fiscal iced ignite jovial linger molten sunny timid upward verbal yummy autumn castle climb column design honor lamb salmon
cairn caviar cruet dahlia ensign geyser jalopy lariat mohair ocelot pewter sienna sierra siphon toucan ankle enamel organ
oaken tufted swanky spry tawny peppy zany dapper frisky nifty placid gilded wiry dewy perky frilly dainty lacy sunlit stout regal quaint fleet witty
upbeat plump lavish nimble avid jolly alpine serene lush candid ample fond kingly focal cubic limber twisty inky waxy
""".split())

# 4. Letters that sound alike over the phone.
CONFUSABLE = [set("bcdegptvz"), set("mn"), set("fs"), set("aj k".replace(" ", "")), set("iy"), set("qu")]

def confusable(a: str, b: str) -> bool:
    if len(a) != len(b):
        return False
    diffs = [(x, y) for x, y in zip(a, b) if x != y]
    if len(diffs) != 1:
        return False
    x, y = diffs[0]
    return any(x in g and y in g for g in CONFUSABLE)

FOLDER = Path(__file__).resolve().parents[2] / "src" / "Alveara.Api" / "Architecture" / "Identity"
SPECS = (("TemporaryPasswordAdjectives.v1.txt", 256, 4, 6), ("TemporaryPasswordNouns.v1.txt", 1024, 4, 7))

def check() -> list[str]:
    problems: list[str] = []
    lists: list[list[str]] = []
    for name, size, low, high in SPECS:
        raw = (FOLDER / name).read_bytes()
        print(f"{name}: sha256 {hashlib.sha256(raw).hexdigest()}")
        text = raw.decode("ascii")
        if "\r" in text or not text.endswith("\n"):
            problems.append(f"{name}: must use LF line endings and end with a newline")
        words = text.split("\n")[:-1]
        lists.append(words)
        if len(words) != size:
            problems.append(f"{name}: {len(words)} words, expected {size}")
        if words != sorted(set(words)):
            problems.append(f"{name}: not sorted or has duplicates")
        problems += [f"{name}: '{w}' is not 4-{high} lowercase letters a-z" for w in words
                     if not (w.isascii() and w.isalpha() and w.islower() and low <= len(w) <= high)]
        problems += [f"{name}: '{w}' is in a fixed rejected set" for w in words if w in HOMOPHONES | BLOCKED | HARD_TO_SPELL | REJECTED_IN_REVIEW]
        problems += [f"{name}: '{a}' and '{b}' sound alike" for i, a in enumerate(words) for b in words[i + 1:] if confusable(a, b)]
    adjectives, nouns = lists
    problems += [f"'{w}' is in both lists" for w in sorted(set(adjectives) & set(nouns))]
    every = adjectives + nouns
    problems += [f"'{a}' is a prefix of '{b}'" for a in every for b in every if a != b and b.startswith(a)]
    return problems

if __name__ == "__main__":
    found = check()
    for p in found:
        print("FAIL:", p)
    print("all mechanical rules pass" if not found else f"{len(found)} problem(s)")
    sys.exit(1 if found else 0)
