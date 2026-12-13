"""Names page data: is a given name still a name on the web?

    uv run python scripts/precompute_names.py [--data web/public/data/packed]

Reads the packed site data (vecs.bin, space_index.json, space_freq.bin) and
writes web/lib/names.json (small, committed).

Name-ness of a word in a year = how many of its 25 nearest neighbours that
year are given names. Neighbours are drawn from words used at least once per
million that year; "given names" is the lexicon below. A word's score only
counts in years where it is used at least 0.2 times per million.

The lexicon has three parts. HAND and EXTRA were written by hand before
looking at any score. FOUND are words the measure itself ranked as names in
2014-16 (at least half their neighbours in HAND + EXTRA), read by hand with
surnames, titles and ordinary words removed. The validation printed at the end
uses HAND only, split five ways, so no name is scored with itself or with a
word chosen because of it.

Verdicts (for words that were names in 2014-16: mean score of 15 of 25 or more):
  s  still a name
  t  taken: the score fell to 40% of its 2014-16 level or less and stayed there
  x  taken, but by casino, pill or shop pages (the web's spam; kept out of the gallery)
  b  borrowed: fell that far for a while and came back
  y  borrowed by spam pages
  d  fading: lost a third or more of its name company with no single year to name
  r  too rare in some years to follow
and for the rest:
  w  a hand-listed name that never mostly sat with names (grace, will, bill)
  n  given back: not a name in 2014-16 (a public figure or a story held it), a name now

The gallery groups, the held row and the skip list are hand-written; every
number, year and neighbour shown is computed, and a gallery word whose verdict
is not "taken" or "borrowed" is dropped.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from config import EMBEDDING_DIM, YEARS  # noqa: E402
from scripts.precompute_feed import SPAM, find, related  # noqa: E402

YEARS = list(YEARS)
K = 25                 # neighbours counted
POOL_PM = 1.0          # neighbours are drawn from words this common that year
PRESENT_PM = 0.2       # below this a vector is the warm start, not the word
EARLY = slice(0, 3)    # 2014-2016
NAME_MIN = 15          # of K: "was a name" in 2014-16
DOWN = 0.4             # a year is "down" at this fraction of the 2014-16 level
BACK = 0.7             # "came back" / "held" at this fraction
SHARP = 0.7            # "taken in a year": the two years before it average this fraction
# A break seen in the final year alone must clear the 99th-percentile one-year
# step for the word's frequency (printed below as "step at ...") with room.
ONE_YEAR_DROP = [(8.0, 7), (4.0, 9), (2.0, 10), (1.0, 13), (0.0, 14)]   # (per million, of K)
NOW_PM = 2.0           # captors are drawn from words this common
SPAM_MORE = {"mills", "crushing", "quarry", "ore", "crusher", "sildenafil", "togel", "situs", "gacor", "toto", "gambler", "rummy", "kash", "microgaming",
             "solitaire", "wig", "wigs", "sarees", "kurta", "gnc", "acv", "escort", "escorts",
             "porn", "sex", "fuck", "fucking", "cock", "ass", "rolex", "cartier", "patek",
             "handbag", "handbags", "backpacks", "outsole", "aimbot", "crossfire"}

HAND = """
aaron abigail adam addison adrian alan albert alberto alex alexa alexander alexandra alexis
alfred alice alison allison alvin alyssa amanda amber amelia amos amy andrea andrew andy angel
angela angelica angelina ann anna anne annette annie anthony antonio april archie aria arlene
arnold arthur ashley aubrey audrey august austin autumn ava bailey barbara barney barry bart
becky ben benjamin bernard bernie beth betsy betty beverly bianca bill billy blake bob bobby
bonnie boris brad bradley brandon brenda brendan brent brett brian brianna bridget brittany
brooke bruce bryan caitlin caleb calvin cameron camila carl carla carlos carmen carol carole
caroline carolyn carter catherine cathy cecil cecilia celia chad charles charlie charlotte chase
cheryl chester chloe chris christian christina christine christopher cindy claire clara clarence
clark claude clayton clifford clinton clyde cody cole colin colleen connie connor conrad cora
cornelius courtney craig crystal curtis cynthia daisy dale damian damon dan daniel danielle
danny dante daphne darius darlene darrell darren darryl dave david dawn dean debbie deborah
debra delia della denise dennis derek derrick destiny dewey diana diane diego dominic don donald
donna donovan dora doris dorothy doug douglas drew duane dustin dwayne dwight dylan earl ed
eddie edgar edith edmund edna eduardo edward edwin eileen elaine eleanor elena elias elijah
elise eliza elizabeth ella ellen ellie elliot elliott elmer elsa elsie emilia emily emma
emmanuel emmett emmy eric erica erika erin ernest estelle esther ethan ethel eugene eva evan
evelyn everett fabian faith felix fernando finn fiona flora floyd frances francis francisco
frank franklin fred frederick freya gabriel gabriella gabrielle gail garrett gary gavin george
georgia gerald geraldine gertrude gilbert gina glen glenda glenn gloria gordon grace graham greg
gregory greta griffin guy gwen hailey haley hannah harmony harold harper harriet harrison harry
harvey hazel heather hector heidi helen henry herbert herman holly homer hope horace howard hugh
hugo hunter ian ida imogen ingrid irene iris irma irving isaac isabel isabella isabelle ivan ivy
jack jackie jacob jacqueline jake james jane janet janice jared jasmine jason jasper javier jay
jayden jean jeanette jeanne jeff jeffrey jenna jennifer jenny jeremy jerome jerry jesse jessica
jesus jill jim jimmy joan joanna joanne joaquin jocelyn jodi jody joe joel john johnny jon jonah
jonathan jordan jorge jose joseph josephine josh joshua josie joy joyce juan juanita judith judy
julia julian julie julius june justin kai kaitlyn kara karen kate katherine kathleen kathryn
kathy katie kay kayla keith kelly kelsey ken kendra kenneth kevin kim kimberly kira kirk krista
kristen kristin kristina kyle lacey lana lance landon lane lara larry laura lauren laurie
lawrence layla leah leigh lena leo leona leonard leroy leslie lester levi liam lila lillian lily
linda lindsay lindsey lionel lisa liz lloyd logan lois lola loretta lori lorraine louis louise
lucas lucia lucille lucy luis luke luna luther lydia lynn lynne mabel madison mae maggie maisie
malcolm mandy manuel marcia marcus margaret margo maria marianne marie marilyn mario marissa
marjorie mark marlene martha martin martina marvin mary mason matt matthew maureen maurice max
maxwell maya megan meghan melanie melinda melissa melody melvin mercedes meredith mia michael
michelle miguel mike mildred milton mindy miranda miriam mitchell molly monica morris myra myron
nadia nancy naomi natalie natasha nate nathan nathaniel neal neil nell nellie nelson nicholas
nick nicole nigel nina noah noelle nora norma norman olga oliver olivia orville oscar otis owen
paige pamela patricia patrick patty paul paula pauline pearl pedro peggy penelope penny percy
pete peter phil philip phillip phoebe phyllis polly preston priscilla quentin rachael rachel
ralph ramona randy ray raymond rebecca regina reginald renee rex rhonda ricardo richard rick
ricky riley rita rob robert roberta roberto robin rodney roger roland ron ronald rosa rosalie
rosemary ross roxanne roy ruby rudolph rufus russell ruth ryan sabrina sadie sally sam samantha
samuel sandra sara sarah savannah scarlett scott sean selena serena seth shane shannon sharon
shaun sheila shelby shelly sheri sherman sherry shirley sidney sierra simon sofia sonia sophia
sophie spencer stacey stacy stan stanley stella stephanie stephen steve steven stuart sue summer
susan suzanne sylvia tabitha tamara tammy tanya tara taylor ted teresa terrence terry tessa
thelma theo theodore theresa thomas tiffany tim timothy tina toby todd tom tommy tony tracey
tracy travis trevor tristan troy trudy tucker tyler tyrone ursula valerie vanessa vera vernon
veronica vicki victor victoria vincent viola violet virgil vivian wade wallace walter wanda
warren wayne wendell wendy wesley wilbur will willard william willie wilma winnie winston wyatt
xavier yvette yvonne zach zachary zoe zoey
""".split()

EXTRA = """
lukas carlo leonardo salvatore vito dario enrico gianni riccardo daniele marcello gabriele maurizio
chiara sylvain rolf michal marko sami remy mika amara izzy jojo carina nikolas maja sacha lucian
raoul artie lennie tish viv bri arlo
mohammad abdullah ismail hamid rahman hussain abbas rashid anwar saleh mahmoud salman amir khaled
akbar aziz malik osama tariq karim nasser youssef samir zainab amina khadija mariam maryam noor
bilal imran farid jamal
krishna anand shankar chandra prasad manoj rakesh vikas vivek nikhil rohan aditya ankit gaurav
karan deepika aishwarya kareena shreya divya lakshmi meera sita gita rekha asha usha
wilhelm georg johannes josef christoph ulrich werner rudolf matthias lars jens anders henrik sven
bjorn giorgio viktor dmitry akira hiroshi yuki sakura kenji takashi kwame
abdul abraham ahmad ahmed aisha alain alejandro alexei alfonso alfredo ali alistair amit
anastasia andre andrei andres angus anil anjali antoine anton ariana arjun armando arun ashok
bella bruno byron cesar ciara declan deepak delilah demetrius devon didier dimitri dirk dmitri
dolly dominique ekaterina eli elle elton emilio enrique ernesto esteban etienne ewan ezra fatima
federico felipe francesco francois franz freddie friedrich gilles giovanni giuseppe grady graeme
guillaume guillermo gunnar gustavo hamish hans hassan heath heinrich henri hussein iain ibrahim
ignacio igor irina jacques jade jeremiah jermaine johan johann julien juliet julio karl katy
keira kent khalid kieran kiran klaus lamar laurent lee leopold lorenzo luc ludwig luigi luisa
lyle mahesh marcel marco marcos mariah mathieu michel mikhail mila mohamed mohammed muhammad
mustafa natalia neha niall nicolas nikolai noel oleg olga olivier omar ophelia otto pablo paola
paolo pascal pat philippe pierre pilar pooja priya quincy rafael rahul raj rajesh ramesh ramon
raul ravi rochelle rodrigo rohit roscoe sanjay saul seamus sebastian sergei sergio silvia stefan
stevie sunil suresh susana svetlana tatiana teddy thaddeus thierry trent tyra vijay vikram
vivienne vladimir winona wolfgang woody yuri yusuf yves
""".split()

# Names people will type that are famous for one bearer or are also a word.
# They get an answer but are never counted as names among a word's neighbours.
ASK = """hillary barack kamala elon melania ivanka britney kanye kobe beyonce rihanna oprah lebron
madonna miley demi kourtney khloe zendaya malala narendra jeb mitt newt sandy katrina eve eden nova
aurora olive sage ginger rose chanel lincoln ada zelda adele gwyneth""".split()

FOUND = """
abbie abby abel abner addie addy adolph adriana adrien adrienne agnes aidan aiden aimee alana
alden alec alessandra alessandro alexandre alfie alicia alina alisa alissa alix allan allegra
alli allie allyson alva alvaro aly alyson amie andi andrey angelique angelo angie anita annabel
annabelle annika antoinette antonia anya archibald ari arianna ariel armand arnaud arnie aron
arturo asher ashlee ashleigh ashton astrid augustus barb barnaby bartholomew bea beatrice
beatrix beau becca belinda belle benji benny bernadette bernardo bernice bert bertha bertie
bertram bertrand beryl bessie bethany bette bev billie blaine blair blanche blythe bobbi bobbie
braden brandi bree brendon bret briana brigid brigitte brittney brody bryce bucky burt butch
cade caitlyn callie camilla camille candace candice cara carly carrie casey casper cassandra
cassidy cassie cate catharine cece cedric celeste chantal charlene charley chaz cheri cherie
chet chrissy christa christophe christy chuck clare clarissa claudia claudio clem clement
clementine cleo clint clive colby colette collin colton conor constance cordelia corey corinne
cornelia corrie cory cris crispin cristian cristina curt cyndi cyril damien dana dane dani
daniela dara darcy daria darin darla darrin daryl davey davy deanna deb debby dee deirdre
delores dena denis denny desiree desmond devin dexter dianna dianne dick dina dinah dion dixie
dolores dona donnie donny doreen dorian dorothea dottie dru dudley earle ebenezer edd eddy edie
edmond effie eldon elia elinor elisabeth elisha elissa eloise elwood emil emile emilie enid
erick erik ernie errol erwin etta eugenie eunice evangeline evie fanny fay faye felicia felicity
florence francesca francine franco frankie frans freddy frederic fredrick fritz gabby gabe gabi
gabriela gale galen garret garry garth gayle gemma genevieve geoff geoffrey georges georgie
georgina gerard geri gerry gianna gideon gigi gil giles gillian gino gladys godfrey goldie
gonzalo grayson gregg gregor gretchen grover guido gus hal halle hank hanna hattie hayley helena
helene henrietta hilary hilda hiram howie hubert humphrey ike inez irwin jace jaclyn jacqui jada
jaden jaime jamie jana janelle janie janine janis jarrett jasmin jayne jeannette jeannie jed jen
jenn jenni jennie jess jessie jillian jo joann jodie joey johanna johnnie jonas jonathon jonny
josiah judd jude judi jules juliana julianne juliette justine kaitlin kari karin karina karla
kasey kat katelyn katharine kathie katia kaye kaylee kelli kellie kendall kendrick kenny keri
kermit kerri khalil kiara kiki kiley kingsley kip kirsten kirsty kris kristi kristian kristine
kristy krystal kurt kurtis kylie kyra laney larissa laurence laverne lea leander leann leanne
leila leland len lenny lenore leon lesley lew lexi lexie libby lili lillie lina liv liza lizzie
lizzy lonnie lora loren lorena lorna lorne lottie lou louie louisa luca luciano lucien lucinda
lula lulu lyn lynda lynette mackenzie maddie maddy madeleine madeline maeve magdalena malia
mallory mamie mara marc marcelo marcy marge margie margot marguerite mari marian marianna marisa
marius markus marla marlon marnie marsha marta marti marty marv mathew mathias matilda mattie
matty maud maude maura mauricio mauro maury mavis maxime maxine meagan meg mel melba merle micah
michaela micheal michele mick mickey micky mikey millie milly milo milt mimi mina minerva minnie
mira misha missy mitch moira mollie mona monika monique monty mortimer muriel myles nadine
nathalie neale ned nestor nicky nicola nik niki nikki nolan octavia ollie oswald paco paloma pam
patsy patti paulina percival petra philippa piper pippa portia quinn rachelle rae randal randi
raphael raquel rebekah reese rena rene reuben reva rhea rhett rhoda rhys richie robb robbie
robby robyn rocco roddy roderick rodger ronan ronnie rory rosalind rosie rowan roz rudy rupert
russ russel sabina sabine sallie sammy samson sandi sasha sawyer scotty selina selma serge
seymour shana shari shauna shawn shay shayne sheena sheldon shelley sherri sheryl sid silas
simone siobhan skye skylar skyler sloane solomon sonja sonny sonya stefanie stefano steph
stephan stu susanna susannah susanne susie suzie suzy sybil sylvester sylvie talia tami tania
tanner tasha terence teri terri tess thea therese thom tia tilly timmy titus tobias tobin toni
tonya tori traci trey tricia trina trish trisha ty tyrell tyson valentin valentina vern vic
vicente vickie vicky vince vinnie vinny vlad waldo wally weldon wes whitney wilfred willa willem
willy yasmin yolanda zac zack zak zander zane zeke
""".split()

# Controls for the validation only.
SURNAMES = """smith johnson williams brown jones miller davis wilson anderson moore jackson thompson
white harris robinson walker young allen king wright hill green adams nelson baker hall campbell
roberts phillips evans turner parker collins edwards stewart morris murphy cook rogers morgan cooper
peterson reed bailey bell kelly howard ward cox richardson wood watson brooks bennett gray hughes
price sanders myers long ross foster powell jenkins perry russell sullivan butler barnes fisher
henderson coleman simmons patterson jordan reynolds hamilton graham wallace woods cole west hayes
gibson bryant ellis stevens murray ford marshall owens harrison""".split()
ORDINARY = """table window river money house garden school doctor music water paper street market
bridge engine camera coffee bread winter summer city country student teacher software computer phone
bitcoin election football recipe hotel flight weather mountain forest ocean kitchen bedroom price
loan insurance cancer protein exercise yoga novel poem movie theater painting guitar piano church
prayer army police court lawyer judge tax budget energy solar battery plastic steel concrete cotton
leather shirt shoes hat dog cat horse bird fish tree flower grass rain snow storm sun moon star
planet science physics chemistry biology history language english french german spanish italian
london paris york texas california google amazon facebook apple microsoft twitter president senator
minister company manager engineer nurse farmer driver writer singer actor""".split()

# --- the gallery (hand-written; numbers and neighbours are computed) -----------
# (id, title, note, words)
GALLERY = [
    ("machines", "Taken by a machine",
     "A voice assistant, a chat model, a radio standard and the battery electric vehicle.",
     ["alexa", "claude", "arlo", "lora", "bev"]),
    ("bearer", "Taken by one bearer",
     "Two candidates, a rapper and a quarterback. One protest summer borrowed a name and gave it back.",
     ["donald", "bernie", "kendrick", "jayden", "floyd"]),
    ("things", "Taken by a storm, a place or a thing",
     "Two hurricanes, then words that were always both: on the web, the other meaning won.",
     ["irma", "helene", "petra", "mara", "leo", "patty", "dane", "mae", "clementine"]),
    ("half", "Half taken",
     "No single year, but a famous bearer or another meaning now shares the word.",
     ["kylie", "billie", "boris", "florence", "mickey", "sue", "jasper", "octavia"]),
    ("back", "Given back",
     "The other direction. In 2014 a politician, a singer or a character held the word; "
     "as they left the news it went back to being a name.",
     ["harry", "kerry", "christie", "gabrielle", "ginny", "danica", "adele", "gwyneth", "norah"]),
]
HELD = ["karen", "chad", "becky", "kyle", "stan", "felicia", "greta", "meghan", "jeffrey", "harvey", "monica", "tiffany"]
# Read by hand and kept out of the gallery lists that are built automatically.
SKIP = set()
# "Not a name then, a name now" also catches surnames and words. Read by hand:
# these are the given names among the words that passed the test.
REVERSE_KEEP = set("""harry kerry bella christie gabrielle manny reggie gareth emanuel ferdinand lex
ginny gracie henrik issa aldo patrice nelly lindy maia ilya jarrod bela danica norah giancarlo baz
talib gaby dany esme eoin inge kaz tilda goran niklas rasheed brayden hakeem lita adriano tobi
patrik adele gwyneth""".split())
# Passed the same test but dropped on reading: the 2014-16 score was low from
# noise or because the neighbours were names missing from the lexicon:
# niko axel thaddeus tana killian jem saleh abi rafe blakely walid


def unit(x):
    return x / (np.linalg.norm(x, axis=-1, keepdims=True) + 1e-9)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=ROOT / "web" / "public" / "data" / "packed")
    ap.add_argument("--out", type=Path, default=ROOT / "web" / "lib" / "names.json")
    ap.add_argument("--nn-cache", type=Path, help="save/load the neighbour table (for iterating)")
    ap.add_argument("--review", action="store_true", help="print every verdict that is not 'still'")
    args = ap.parse_args()

    ny = len(YEARS)
    words = json.load(open(find(args.data, "space_index.json")))["words"]
    n = len(words)
    ix = {w: i for i, w in enumerate(words)}
    V = unit(np.array(np.memmap(find(args.data, "vecs.bin"), dtype="<f4", mode="r",
                                shape=(n, ny, EMBEDDING_DIM))))
    F = np.fromfile(find(args.data, "space_freq.bin"), dtype="<f4").reshape(ny, n).T
    present = F >= PRESENT_PM

    # --- K nearest neighbours of every word in every year ---
    NN = np.zeros((n, ny, K), dtype=np.int32)
    cached = args.nn_cache and args.nn_cache.exists()
    if cached:
        NN = np.load(args.nn_cache)
    for y in range(0 if not cached else ny, ny):
        pool = np.where(F[:, y] >= POOL_PM)[0]
        B = V[pool, y]
        where = np.full(n, -1)
        where[pool] = np.arange(len(pool))
        for s in range(0, n, 2048):
            S = V[s:s + 2048, y] @ B.T
            rows = np.arange(s, min(s + 2048, n))
            own = where[rows] >= 0
            S[np.where(own)[0], where[rows][own]] = -9.0   # never its own neighbour
            top = np.argpartition(-S, K, axis=1)[:, :K]
            order = np.argsort(-np.take_along_axis(S, top, 1), axis=1)
            NN[s:s + 2048, y] = pool[np.take_along_axis(top, order, 1)]
        print(f"neighbours {YEARS[y]}: pool {len(pool):,}", flush=True)

    if args.nn_cache and not cached:
        np.save(args.nn_cache, NN)

    def count(lex):
        isn = np.zeros(n, bool)
        isn[[ix[w] for w in lex if w in ix]] = True
        return isn[NN].sum(2).astype(float)

    hand = [w for w in dict.fromkeys(HAND) if w in ix]
    lexicon = sorted(set(w for w in HAND + EXTRA + FOUND if w in ix))
    in_lex = np.zeros(n, bool)
    in_lex[[ix[w] for w in lexicon]] = True

    # --- validation: HAND only, five folds, each scored with the other four ---
    early_ok = present[:, EARLY].all(1)
    rng = np.random.default_rng(42)
    perm = rng.permutation(len(hand))
    held_out = np.zeros(len(hand))
    for f in range(5):
        fold = perm[f::5]
        train = [hand[j] for j in perm if j not in set(fold.tolist())]
        c = count(train)[:, EARLY].mean(1)
        held_out[fold] = c[[ix[hand[j]] for j in fold]]
    full_hand = count(hand)[:, EARLY].mean(1) * 0.8      # same lexicon size as a fold
    ordinary = full_hand[[ix[w] for w in ORDINARY if w in ix]]
    surn = full_hand[[ix[w] for w in SURNAMES if w in ix]]
    rest = np.where(early_ok & ~in_lex)[0]
    rnd = full_hand[rng.choice(rest, 5000, replace=False)]
    auc = float((held_out[:, None] > rnd[None, :]).mean() + 0.5 * (held_out[:, None] == rnd[None, :]).mean())
    validation = {
        "hand": len(hand), "lexicon": len(lexicon),
        "heldMedian": round(float(np.median(held_out)), 1),
        "heldHalf": round(float((held_out >= K / 2).mean()), 3),
        "heldAny": round(float((held_out >= 5).mean()), 3),
        "ordinaryN": int(len(ordinary)), "ordinaryMedian": round(float(np.median(ordinary)), 1),
        "ordinaryMax": round(float(ordinary.max()), 1),
        "surnameMedian": round(float(np.median(surn)), 1),
        "randomP99": round(float(np.percentile(rnd, 99)), 1), "auc": round(auc, 3),
    }
    print("validation:", validation)
    low = sorted((held_out[j], hand[j]) for j in range(len(hand)) if held_out[j] < 5)
    print(f"  hand names scoring under 5 held out ({len(low)}):", " ".join(w for _, w in low))

    # --- scores with the full lexicon ---
    C = count(lexicon)
    C[~present] = np.nan
    E = np.nanmean(np.where(present[:, EARLY], C[:, EARLY], np.nan), axis=1)
    E[~early_ok] = np.nan

    # year-to-year step by frequency, over words that were names: the noise a verdict must clear
    was = np.where(early_ok & (E >= NAME_MIN) & in_lex)[0]
    noise = []
    for lo, hi in [(0.2, 1), (1, 2), (2, 4), (4, 8), (8, 1e9)]:
        m = (F[was].mean(1) >= lo) & (F[was].mean(1) < hi)
        d = np.abs(np.diff(C[was][m], axis=1)).ravel()
        d = d[~np.isnan(d)]
        noise.append({"pm": [lo, None if hi > 1e8 else hi], "n": int(m.sum()),
                      "median": float(np.median(d)), "p90": float(np.percentile(d, 90)),
                      "p99": float(np.percentile(d, 99))})
        print(f"  step at {lo}-{hi}/M: n={m.sum()} median {np.median(d):.0f} "
              f"p90 {np.percentile(d, 90):.0f} p99 {np.percentile(d, 99):.0f}")

    hand_names = [ix[w] for w in hand if early_ok[ix[w]] and E[ix[w]] >= NAME_MIN and present[ix[w]].all()]
    band = {"lo": [int(x) for x in np.percentile(C[hand_names], 10, axis=0)],
            "mid": [int(x) for x in np.percentile(C[hand_names], 50, axis=0)],
            "hi": [int(x) for x in np.percentile(C[hand_names], 90, axis=0)]}
    print("band:", band)

    spam = SPAM | SPAM_MORE

    def near(i, yi, k=4, names=None):
        """Nearest words that year (NOW_PM or more). names=False: skip the lexicon."""
        pool = np.where((F[:, yi] >= NOW_PM) & (in_lex if names else ~in_lex if names is False else True))[0]
        s = V[pool, yi] @ V[i, yi]
        out = []
        for j in np.argsort(-s)[:80]:
            w = words[pool[j]]
            if len(w) < 3 or related(w, words[i]) or any(related(w, o) for o in out):
                continue
            out.append(w)
            if len(out) == k:
                break
        return out

    def classify(i):
        """-> (code, year index or None, year index whose neighbours show the captor)."""
        c, e = C[i], E[i]
        if not present[i].all():
            return "r", None, None
        down = c <= DOWN * e
        run = 0
        while run < ny - 3 and down[ny - 1 - run]:
            run += 1
        need = next(d for pm, d in ONE_YEAR_DROP if F[i].mean() >= pm)
        late = float(np.mean(c[-3:]))
        if run == 0 and c[-1] <= 0.5 * e and e - c[-1] >= need:
            run = 1                       # the final year alone: half gone, and clear of the noise
        elif run == 1 and e - c[-1] < need:
            run = 0
        if run >= 1:
            y0 = ny - run
            if np.mean(c[y0 - 2:y0]) >= SHARP * e:
                return "t", y0, ny - 1
            return "d", None, ny - 1      # it went, but over years: no one year to name
        # a dip: two down years in a row (one is enough for a common word), then back
        best = None
        y = 3
        while y < ny:
            if down[y]:
                z = y
                while z + 1 < ny and down[z + 1]:
                    z += 1
                if (z - y + 1 >= 2 or F[i].mean() >= 4.0) and (best is None or z - y > best[1] - best[0]):
                    best = (y, z)
                y = z + 1
            else:
                y += 1
        if best and best[1] < ny - 1 and c[-1] >= BACK * e:
            return "b", best[0], int(best[0] + np.argmin(c[best[0]:best[1] + 1]))
        if late <= BACK * e and e - late >= 5:
            return "d", None, ny - 1
        return "s", None, None

    entries, review = {}, []
    for i in was:
        w = words[i]
        code, yi, cap = classify(i)
        strip = "".join("-" if np.isnan(x) else np.base_repr(int(x), 36).lower() for x in C[i])
        ent = [code, strip]
        if code in "tbd":
            then = near(i, 0, names=True)
            now = near(i, cap, names=False if code != "d" else None)
            if code in "tb" and sum(x in spam for x in near(i, cap, 8, names=False)) >= 1:
                code = ent[0] = "x" if code == "t" else "y"
            ent += [YEARS[yi] if yi is not None else 0, " ".join(then), " ".join(now)]
            if code in "by":
                ent.append(YEARS[cap])
            review.append((code, w, float(F[i].mean()), strip, ent[2], then, now))
        entries[w] = ent
    # hand-listed names that were never mostly names
    for w in sorted(set(HAND + EXTRA + ASK)):
        i = ix.get(w)
        if i is None or w in entries or not early_ok[i]:
            continue
        strip = "".join("-" if np.isnan(x) else np.base_repr(int(x), 36).lower() for x in C[i])
        entries[w] = ["w", strip, 0, "", " ".join(near(i, ny - 1, names=False))]
    # the reverse: not a name in 2014-16, a name in 2023-25
    L = np.nanmean(C[:, -3:], axis=1)
    for i in np.where(present.all(1) & (E <= BACK * NAME_MIN) & (L >= NAME_MIN) & (L - E >= 9))[0]:
        w = words[i]
        if (w in entries and entries[w][0] != "w") or w not in REVERSE_KEEP or (C[i, EARLY] >= NAME_MIN).any():
            continue
        strip = "".join(np.base_repr(int(x), 36).lower() for x in C[i])
        first = next(y for y in range(3, ny) if C[i, y] >= NAME_MIN and np.mean(C[i, y:]) >= BACK * NAME_MIN)
        entries[w] = ["n", strip, YEARS[first], " ".join(near(i, 0)), " ".join(near(i, ny - 1))]
        review.append(("n", w, float(F[i].mean()), strip, YEARS[first], near(i, 0), near(i, ny - 1)))

    counts = {}
    for e in entries.values():
        counts[e[0]] = counts.get(e[0], 0) + 1
    print("verdicts:", counts)
    if args.review:
        for code in "txbydn":
            print(f"--- {code}")
            for r in sorted((r for r in review if r[0] == code), key=lambda r: -r[2]):
                print(f"{r[1]:12s} {r[2]:6.1f} {r[3]} {r[4]}  {' '.join(r[5])} -> {' '.join(r[6])}")

    gallery = []
    for gid, title, note, ws in GALLERY:
        kept, want = [], {"back": "n", "half": "d"}.get(gid, "tb")
        for w in ws:
            e = entries.get(w)
            if not e or e[0] not in want or w in SKIP:
                print(f"gallery/{gid}: {w} dropped ({e[0] if e else 'no entry'})")
                continue
            kept.append(w)
        gallery.append({"id": gid, "title": title, "note": note, "words": kept})
        print(f"gallery/{gid}: " + ", ".join(f"{w} {entries[w][2]} [{entries[w][3] if gid == 'back' else entries[w][4]}]" for w in kept))
    held = [w for w in HELD if entries.get(w, ["?"])[0] == "s"]
    print("held:", held, "dropped:", [w for w in HELD if w not in held])

    out = {"years": YEARS, "k": K, "nameMin": NAME_MIN, "band": band, "validation": validation,
           "noise": noise, "counts": counts, "gallery": gallery, "held": held, "names": entries}
    args.out.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {args.out} ({args.out.stat().st_size:,} bytes, {len(entries)} words)")


if __name__ == "__main__":
    main()
