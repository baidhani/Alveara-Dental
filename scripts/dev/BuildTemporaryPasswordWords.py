"""
ALV-N027 (U-047, N27-S1-04): builds the frozen word list for Word-Word-NN temporary passwords.

Run once by a developer; its output (src/Alveara.Api/Architecture/Identity/TemporaryPasswordWords.v1.txt) is committed and versioned, and is never
regenerated at runtime. Deterministic: the same candidates always give the same list. Rules (pinned again by a .NET test on the committed file):
  1. 4 to 6 letters, a-z only, stored lowercase, US spelling;
  2. no homophones (a word that sounds like another English word is dropped: HOMOPHONES below);
  3. no offensive, sensitive or medical term (BLOCKED below);
  3a. easy to spell when heard over the phone: no silent letters, foreign spellings or words with a competing spelling (HARD_TO_SPELL below);
  4. no confusable pair: two words of the same length that differ in exactly one position, where the two letters sound alike over the phone
     (CONFUSABLE groups), keep only the alphabetically first;
  5. no word that is a prefix of another (the longer word is dropped);
  6. exactly 1,024 words: the alphabetically first 1,024 survivors.
Usage: python scripts/dev/BuildTemporaryPasswordWords.py [--check]   (--check only prints counts; nothing is written)
"""
import sys
from pathlib import Path

CANDIDATES = """
acorn actor adobe agent alarm album alley alpine amber ample anchor angle ankle annex apple apron arcade arch arena argue armor arrow aspen atlas attic audio august autumn avenue award
bacon badge bagel baker balcony ballad bamboo banjo banner barber barley barn barrel basil basin basket batch beacon beagle beaker beaver bench beret berry bicycle bingo birch bison blanket blazer blend blimp blink bliss block bloom blossom blue bluff board boat bobcat bonnet bonus booth border bottle boulder bounce bowl bowtie brain branch brand brass brave bread breeze brick bridge brief bright brisk broad brook broom brush bubble bucket buckle budget buffalo bugle bundle bunny burger butter button buzzer
cabin cable cactus cadet cake calm camel camera camp canal candle candy canoe canvas canyon cape caramel carbon cargo carpet carrot carton castle catalog cedar cellar cement census cereal chalk chance chapel charm chart chase cheer cherry chess chief chime chimney chip choice chorus cider cinema circle circus citrus city civic clam clap clay clever cliff climb clock cloud clover coach coast cobalt cocoa coconut comet comic compass condor cookie copper coral cork corner cotton couch cougar country cousin cover coyote crab cradle craft crane crate crayon cream credit creek crest cricket crisp crown cruise crumb crystal cube cupid curtain cushion cycle cymbal
daisy dancer dart dash dawn decade deck delta denim depot desert design desk dial diary diesel dinner dipper disc dock dolphin domino donkey donut doodle dove dozen dragon drama drawer dream dress drift drink drum duck dune dusk
eagle easel echo eclipse edge elbow elder elk ember emerald empire enamel engine envoy epic equal escape essay ever exact exile expert
fabric falcon fancy farm feast feather fence ferry fiddle field fiesta finch fire fiscal fjord flag flame flash flask fleet flint float flock floor flute focus forest forge fork fossil fountain fox frame fresh fridge frost fruit fudge funnel
gadget galaxy gallon garden garlic garnet gazebo gear gecko gem genre giant ginger glacier glad glass glider globe glove glow goat golden goose gopher gospel gourd grain grand granite grape graph grass gravel gravy green grid grill grove guitar gulf gull
habit hammer hamster harbor harp harvest hatch haven hawk hazel helmet hemlock herald herb hero heron hiker hill hinge hippo hobby hockey honey hood hook hope horizon hornet hostel hotel humble hummus hunter husky hybrid
icicle icon igloo image impact index indigo inlet input insect island ivory
jacket jaguar jamboree jasmine jazz jeans jelly jester jewel jigsaw jockey jogger joke jolly journal joy judge juice jumbo jungle jury
kayak kernel kettle kiosk kitten kiwi knob koala
label ladder ladle lagoon lake lamb lamp lantern laptop large lark laser latch lava lawn layer leaf ledge legend lemon lens lever liberty lilac lily limber linen lion liquid lizard llama lobby lobster locket lodge logic lotus lucky lumber lunar lunch
macaw magnet magpie mango manual maple marble march margin marina market marsh mascot matrix meadow medley melon memo menu merit meteor method metro midday mighty mile mint minute mirror mitten mixer model modem mohair molar monkey monsoon moose mosaic moss motel motor mound mount muffin mural museum music mustard myth
napkin narrow nation native nature nectar needle nephew nest nickel noble noodle north notch novel nugget number nutmeg
oasis oatmeal ocean octave office olive omega onion opal opera orange orbit orchid organ origin osprey otter outfit oval oven owl oxygen oyster
pacific paddle pagoda palace palm panda panel panther papaya parade parcel parish parka parrot pasta pastel patio pearl pebble pecan pedal pelican pencil penguin pepper pewter piano picnic pigeon pilot pine pirate pistol pixel pizza planet plaza plenty plush pocket poem poet polar polka pond pony poodle poplar poppy porch portal potato pouch powder prairie prism prize prose public puddle puffin pulse pumpkin puppet puzzle pyramid
quail quartz queen quest quiet quill quilt quiz quota
rabbit raccoon radar radio radish raft rafter rally ranch random ranger rapid raven razor recipe record reef reform relay relic remedy rescue resort rhyme ribbon rider ridge rifle ripple river robin rocket rodeo roof rookie rooster rope rover royal ruby rugby ruler rumble runway rustic
saddle safari saga salad salmon salsa salute sandal satin sauce saucer savvy scale scarf school scooter scout scroll sector sedan seed senior sensor sequel shadow shark shelf shell sheriff shield shovel shrimp signal silver simple siren sketch skiff sled slice slogan sloth smile snack snail snow soccer sock sofa solar solid sonnet source spade spark sparrow spider spiral splash sponge spoon sport spring sprout spruce square squid stable stadium stamp star statue steam stereo stick stone stool storm story stove straw stream street studio sugar summit sunny sunset super surf swan sweater swift symbol syrup
table tablet taco talent tango tank tartan teapot temple tender tennis tent thicket thimble thistle thunder ticket tiger timber tinsel title toast token tomato topaz torch toucan tower trail train travel tray treaty trend tribe trivia trophy trout truck trumpet trunk tulip tumble tuna tundra tunnel turkey turtle tutor tuxedo twig twin
umber umpire uncle unicorn union unit upbeat upland urban utmost
valley valve vapor vector velvet vendor venture verse vessel video viking villa violet violin virtue visor vista vivid vocal volume voyage vulture
wafer waffle wagon walnut walrus wander warmth wasabi water wave wealth weasel weaver wedge wharf wheat whisk whistle widget willow window winter wizard wolf wombat wonder woods worker wrench
yacht yarn yearly yellow yodel yogurt young youth yummy
zebra zenith zero zigzag zinc zipper zodiac zone
amigo acre adult agile aisle alder algae alien alpha anvil arbor ardent armada aroma ascot asset atom avid axis
bale bandit banjo basalt bayou beetle belfry bellow bigot biscuit bistro blade bland blaze bloke blond bonsai bonfire bounty bouquet boxer brain braid brandy bravo breach brisket bronze brunch buggy bulb bunker burlap burrow bushel butane
cadet cairn cameo canopy cantor carafe cargo carol casino cavern caviar celery cello chain chalet chant chapel cheddar cheetah chisel chowder cinder clarinet clasp claw cleat cloak clog cobra cobweb coffee coin collar column combo comma conch cone corral cosmic cove cowboy crater crow cruet cuckoo cumin cupcake curry custard
dagger dahlia dairy damsel dandy debut decal decoy delay deputy derby dingo diner disco ditto divot docket dodge dome doodle dragon drone dryer duet dugout dynamo
earth easy eaves elixir elm emblem emu ensign entry envy ether evening exit
fable facet fairy falcon fennel ferret fever fiber figure filter finale fire fluid flyer foam folio fondue forum fresco frisky frog fuel fungus
gable gala galley gamble gander garage gauge gavel gerbil geyser ghost gift glade glaze glee gnome goblet goblin gold gondola gorge gown grape grotto grouse guava guest guild gumbo gusto
halo hamlet handle hanger harness hearth heather hedge heist helix hermit hiccup hippie holly honor hornet hostel howdy hula humid hurdle hut hymnal
iced idea idiom ignite impala inch inkwell inning iris irony
jalopy jargon javelin jersey jetty jiffy jingle jolt jovial jubilee jumper junior
kebab kennel keypad kidney kilt kimono kindle kingdom kipper kite knack knight knoll kudos
lace lariat lasso latte laurel lavish lawyer leader legacy lentil letter lichen lime limit linger lintel lizard loaf locust lofty loft lolly lumen lute lyric
madam magic mallet mammal manor mantle marlin marrow martin mason meadow mellow mentor mermaid mesa midget mimic minnow mocha modest mogul molten moment monk moped mortar mosque motto mulch mussel muzzle
naval navy nebula nimble ninja noon nougat nova nylon
oath object ocelot odyssey ogre olive omelet onyx opus oracle orator ordeal outlet owner
pace pagan pajama pamper panic pantry parlor parsley pastry patrol pauper pecan pedant pennant peony pepper perch pesto petal pewter phone piccolo pickle piglet pillar pinto pistol pita pixie plank plaid plow plume pocket podium polo pompom poncho pope porter possum potion prawn pretzel prism proton prune pulley puma pupil
quarry quiche quiver
radius ragtime rainbow raisin ramble rascal ratchet rattle realm recess regal reindeer remark rental resin retina rhino riddle rind rink rivet roast robe robot rocky rodent rogue romp roster rotor rouge rubble rudder ruffle rumor rune
sable sachet sage salon salvo sapphire sardine sash satire savanna scallop scamp scarlet scenic schema scone scoop scrap scribe sculpt seal season sentry sequin serene sermon settee shack shaker shanty sherbet shrub sienna sierra silk sinew siphon sitar skate skillet skunk slate sleigh slipper slope smoky smock snappy snorkel snug sober socket soda sonar spatula spinach spindle sprite spur stagger staple steeple stencil steppe stoic stucco sultan sundae swamp swatch sycamore
tabby tackle taffy tailor talon tamale tandem tannin tapir tarot tassel teacup tempo tenor terrace thaw thermal thrush tiara tidal timid tinker tipsy toffee tofu tonic topic totem tram tremor tricky trolley tropic truffle tuba tugboat tunic turban tweed
ukulele ultra umbra unity upward usher
vanilla vault veggie verbal vermin vertex vibe vigil vinyl viola viper visual vortex
waddle wallet wasp watt weekly whimsy wigwam wiggle wildcat windy winner wisdom wobble wonton wool
yeast yeti yonder
zany zealot zesty zinnia
""".split()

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
coffin funeral bullet sword knife spear lasso javelin pulse tonic elixir fungus native tribe turban nation kimono
""".split())

# 3a. Silent letters, foreign spellings, or a competing spelling: hard to write down correctly from a phone call.
HARD_TO_SPELL = set("""
genre fjord gnome knob knack knoll kudos yacht rhyme rhino wharf quiche sachet chalet bouquet beret ascot debut cello schema gauge plaid guava llama aisle
hummus kebab donut yogurt omelet pajama nougat fondue chorus cymbal scenic scone wasabi biscuit gnaw ghost lichen tsunami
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

def build() -> list[str]:
    words = sorted({w for w in CANDIDATES if w.isascii() and w.isalpha() and w.islower() and 4 <= len(w) <= 6})
    words = [w for w in words if w not in HOMOPHONES and w not in BLOCKED and w not in HARD_TO_SPELL]
    kept: list[str] = []
    for w in words:                                          # alphabetical: the first of a confusable pair is kept
        if not any(confusable(w, k) for k in kept):
            kept.append(w)
    kept = [w for w in kept if not any(o != w and w.startswith(o) for o in kept)]   # drop a word that extends another
    return kept

if __name__ == "__main__":
    result = build()
    print(f"survivors: {len(result)}")
    if "--check" in sys.argv:
        sys.exit(0)
    if len(result) < 1024:
        sys.exit(f"only {len(result)} words survive the rules; add candidates")
    out = Path(__file__).resolve().parents[2] / "src" / "Alveara.Api" / "Architecture" / "Identity" / "TemporaryPasswordWords.v1.txt"
    out.write_text("\n".join(result[:1024]) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out}")
