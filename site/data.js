/* E-Service AS koduleht – jagatud andmed ja vormiloogika.
   Sama fail töötab serveris (require) ja brauseris (window.ES), et päringuvormi
   harud, kontroll ja suunamine oleksid mõlemal pool täpselt samad.
   Teenuste tekstid on siin vaikeväärtused; avaldatud sisu tuleb haldusest (applyContent). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ES = api;
})(typeof self !== "undefined" ? self : this, function () {
"use strict";
/* ===== ANDMED: püsivad ID-d ===== */
const ORG = {
  name: "E-Service AS", reg: "10360030", vat: "EE100265745",
  phone: "+372 670 1066", hot: "+372 512 3001", hotHref: "tel:+3725123001", email: "info@eservice.ee",
  offices: [
    { id: "O1", city: "Tallinn", addr: "Salve tn 2a, Tallinn 11612", phone: "+372 670 1066", email: "info@eservice.ee", note: "" },
    { id: "O2", city: "Tartu", addr: "Tehnika 11, Tartu 50104", phone: "+372 512 3046", email: "tartu@eservice.ee", note: "" },
    { id: "O3", city: "Pärnu", addr: "Härma tn 16, Pärnu 80034", phone: "+372 512 3033", email: "info@eservice.ee", note: "" }
  ]
};

/* Päringute saajad (PAKUTUD jaotus; isikud ja aadressid praeguselt kontaktilehelt) */
const RECIPIENTS = {
  R_EHITUS: { role: "Ehitusosakond", person: "Vaido Sooäär", email: "vaido@eservice.ee" },
  R_ALAJ:   { role: "Jaamade ja alajaamade projektijuht", person: "Pavel Maltsev", email: "pavel@eservice.ee" },
  R_SISE:   { role: "Siseelektritööde projektijuht", person: "Viktor Badjonkin", email: "viktor@eservice.ee" },
  R_TARTU:  { role: "Tartu üksus", person: "Tartu kontor", email: "tartu@eservice.ee" },
  R_PROJ:   { role: "Projekteerimisosakond", person: "Indrek Lillemäe", email: "indrek.lillemae@eservice.ee" },
  R_SOLAR:  { role: "Päikeseenergia ja akud", person: "Jaan Räni", email: "solar@eservice.ee" },
  R_ARIK:   { role: "Äriarendus", person: "Madis Hunt", email: "madis.hunt@eservice.ee" },
  R_EV:     { role: "Autolaadijad", person: "Autolaadijate meeskond", email: "autolaadijad@eservice.ee" },
  R_KAIT:   { role: "Käiduosakond", person: "Evgeny Emeliyanov", email: "evgeny@eservice.ee" },
  R_LAB:    { role: "Mõõtelabor", person: "Ahti Sillat", email: "ahti@eservice.ee" },
  R_VORK:   { role: "Võrguhoolduse osakond", person: "Priit Paltmann", email: "priit.paltmann@eservice.ee" },
  R_INFO:   { role: "Üldkontakt", person: "Klienditeenindus", email: "info@eservice.ee" }
};

const ORDER_DEFAULT = [ // PAKUTUD
  ["Saadate päringu", "Vormi vastused jõuavad kohe teenuse eest vastutava inimeseni."],
  ["Täpsustame vajaduse", "Vastutaja võtab ühendust ja vajadusel vaatab objekti üle."],
  ["Saate pakkumuse", "Pakkumuses on tööde ulatus ja hind."],
  ["Teostame töö", "Pärast kokkulepet teeme töö ja anname vajalikud dokumendid üle."]
];

const SERVICES = [
 { id: "S01", slug: "elektritood", facts: [["i-plug", "Kõik pingeklassid", "pistikupesast elektrivõrguni"], ["i-cal", "Alates 1992", "elektritööde kogemus"], ["i-gauge", "Kaablilabor", "rikete otsimine ja teimid"]], group: "ehitus", icon: "i-tower", name: "Elektritööd",
   lead: "Teeme elektritöid alates 1992. aastast: pistikupesast elektrivõrguni.",
   problem: "Objektile on vaja uut elektriühendust, kaabel- või õhuliini, alajaama või hoone elektritöid ning soovite, et kõik teeks üks teostaja.",
   forWho: ["Ehitajad ja arendajad", "Hoonete omanikud ja haldurid", "Tööstus- ja kaubandusettevõtted", "Võrguettevõtted"],
   includes: ["Maakaabelliinid, muhvid ja liinide ümbertõstmine", "Õhuliinide asendamine maakaablitega", "Komplekt- ja hoonesisesed alajaamad, nende renoveerimine ja ajutised alajaamad", "Õhuliinid: isekandvad kaablid, paljad ja kaetud juhtmed, mastid", "Uute ja renoveeritavate hoonete siseelektritööd", "Kaablilabor: rikete otsimine, trasside leidmine ja keskpingekaablite teim"],
   order: ORDER_DEFAULT, contact: { name: "Vaido Sooäär", role: "Ehitusosakonna juht", email: "vaido@eservice.ee", phone: "+372 512 3043" } },
 { id: "S02", slug: "projekteerimine", facts: [["i-pen", "Kõik pingeklassid", "elektrivõrgud ja paigaldised"], ["i-users", "~10 projekteerijat", "täiskohaga meeskond"], ["i-file", "Servituudid", "läbirääkimised maaomanikega"]], group: "ehitus", icon: "i-pen", name: "Projekteerimine",
   lead: "Projekteerime elektrivõrke ja -paigaldisi ning sidevõrke.",
   problem: "Ehituseks, liitumiseks või loa saamiseks on vaja elektri- või sideprojekti ning kokkuleppeid maaomanikega.",
   forWho: ["Arendajad ja ehitajad", "Hoonete omanikud", "Päikesejaamade ja laadimistaristu rajajad", "Võrguettevõtted"],
   includes: ["Välis- ja siseelektrivarustuse projektid", "Välis- ja sisevalgustuse projektid", "Sidevarustuse projektid", "Päikeseelektrijaamade ja laadimispunktide projekteerimine", "Servituudilepingud ja läbirääkimised maaomanikega"],
   note: "Projekteerimisosakonnas on ligi kümme täiskohaga projekteerijat; suuremate projektide jaoks kaasame lisajõude.",
   order: ORDER_DEFAULT, contact: { name: "Indrek Lillemäe", role: "Projekteerimisosakonna juht", email: "indrek.lillemae@eservice.ee", phone: "+372 512 3057" } },
 { id: "S03", slug: "paikesejaamad", facts: [["i-file", "Tasuvusarvutus", "koos toodangu simulatsiooniga"], ["i-sun", "Ka off-grid", "võrguta hoonetele"], ["i-shield", "Käit 24/7", "hooldus ja mõõtmised"]], group: "ehitus", icon: "i-sun", name: "Päikesejaamad",
   lead: "Rajame katuse- ja maapealseid päikesejaamu ning võrguga ühendamata (off-grid) lahendusi.",
   problem: "Soovite toota ise elektrit, vähendada elektri- ja võrgutasusid ning müüa ülejäägi võrku.",
   forWho: ["Eraisikud", "Ettevõtted", "Korteriühistud", "Võrguga ühendamata hoonete omanikud"],
   includes: ["Liitumistaotlus elektrivõrguga", "Projekt koos toodangu simulatsiooni ja tasuvusarvutusega", "Ehitus ja nõutavad dokumendid", "Off-grid lahendused akudega", "Hooldus, DC/AC mõõtmised ja 24/7 käidukorraldus"],
   order: [["Liitumine", "Taotleme liitumise elektrivõrguga."], ["Projekt", "Koostame projekti, toodangu simulatsiooni ja tasuvusarvutuse."], ["Pakkumus ja leping", "Saate võrreldava pakkumuse ja sõlmime lepingu."], ["Ehitus ja dokumendid", "Ehitame jaama ja esitame nõutavad dokumendid."]],
   contact: { name: "Päikeseenergia", role: "Päikesejaamade ja akude meeskond", email: "solar@eservice.ee", phone: "+372 512 3005" } },
 { id: "S04", slug: "akusysteemid", facts: [["i-zap", "Varutoide", "katkestuste ajaks"], ["i-battery", "Börsihind", "odava elektri salvestus"], ["i-gauge", "Sagedusturg", "tulu võrgu stabiliseerimisest"]], group: "ehitus", icon: "i-battery", name: "Akusüsteemid",
   lead: "Akud energia juhtimiseks: autonoomsus, kokkuhoid ja tulu paindlikkusturult.",
   problem: "Soovite vähendada sõltuvust elektrivõrgust, kasutada odavamat börsielektrit ja olla katkestuste ajaks kaitstud.",
   forWho: ["Eraisikud", "Ettevõtted", "Päikesejaama omanikud"],
   includes: ["Erineva võimsuse ja mahutavusega akusüsteemid", "Projekteerimine kuni lubade hankimiseni ja paigaldus", "Juhtimine turutingimuste järgi", "Osalemine sagedusreservide turul partneri Markedroid kaudu"],
   note: "Eeldus: objekt on liitunud võrguga vähemalt mikrotootjana ja peakaitse on vähemalt 3×25 A.",
   order: ORDER_DEFAULT, contact: { name: "Jaan Räni", role: "Akusüsteemid", email: "solar@eservice.ee", phone: "+372 5782 8234" } },
 { id: "S05", slug: "autolaadijad", facts: [["i-ev", "Kuni 400 kW", "kiirlaadijad ärikliendile"], ["i-check", "Täisteenus", "projektist toeni"], ["i-cal", "Alates 1992", "elektritööde kogemus"]], group: "ehitus", icon: "i-charger", name: "Autolaadijad",
   lead: "Paigaldame elektriauto laadijaid kodudesse, kontoritesse ja avalikesse kohtadesse.",
   problem: "Vajate kodu- või ettevõtte laadijat või avalikku laadimistaristut koos projekti ja elektritöödega.",
   forWho: ["Eramuomanikud", "Korteriühistud", "Ettevõtted ja kontorid", "Avaliku laadimise pakkujad"],
   includes: ["Konsultatsioon ja vajaduste analüüs", "Projekteerimine", "Elektritööd ja paigaldus", "Ärikliendile kiirlaadijad kuni 400 kW", "Seadistamine, lõppkontroll ja vajadusel nõuetekohasuse audit"],
   order: [["Konsultatsioon", "Selgitame vajaduse ja võimalused."], ["Projekteerimine", "Koostame lahenduse."], ["Paigaldus", "Teeme elektritööd ja paigaldame laadija."], ["Seadistus ja tugi", "Seadistame, kontrollime ning pakume garantiid ja tuge."]],
   contact: { name: "Autolaadijad", role: "Laadimislahenduste meeskond", email: "autolaadijad@eservice.ee", phone: "+372 5620 6422" } },
 { id: "S06", slug: "kait-ja-hooldus", facts: [["i-zap", "24/7", "operatiivne käiduteenus"], ["i-gear", "350+", "objekti üle Eesti"], ["i-cal", "Alates 1996", "käidukorraldus"]], group: "too", icon: "i-tools", name: "Käit ja hooldus 24/7",
   lead: "Hoiame elektripaigaldisi töös ööpäev läbi. Käidukorraldusega tegeleme alates 1996. aastast.",
   problem: "Elektripaigaldis peab töötama korrektselt ja ohutult ning rikke korral on vaja kiiret abi.",
   forWho: ["Kinnisvara omanikud ja haldurid", "Tööstus- ja kaubandusettevõtted", "Päikesejaamade omanikud", "Avalik sektor"],
   includes: ["Lülitamine, juhtimine, kontroll ja hooldus", "Käidukava koostamine", "24/7 operatiivne käiduteenus", "Rikete kõrvaldamine"],
   note: "Jälgime üle Eesti enam kui 350 objekti.",
   order: ORDER_DEFAULT, contact: { name: "Evgeny Emeliyanov", role: "Käiduosakonna juht", email: "evgeny@eservice.ee", phone: "+372 512 3014" } },
 { id: "S07", slug: "jarelevaataja", facts: [["i-award", "Pädevustunnistus", "järelevaatajal"], ["i-shield", "Vastutus meil", "paigaldise käidu eest"], ["i-file", "Käidukava", "koostame ja hoiame"]], group: "too", icon: "i-checklist", name: "Järelevaataja teenus",
   lead: "Võtame elektripaigaldise kasutamise järelevalve enda vastutusele.",
   problem: "Omanik peab määrama järelevaataja esimese liigi paigaldisele, üle 100 A peakaitsmega madalpingepaigaldisele ja kõigile kõrgepingepaigaldistele.",
   forWho: ["Kinnisvara omanikud ja haldurid", "Tööstusettevõtted", "Kõrgepingepaigaldise omanikud"],
   includes: ["Pädevustunnistusega järelevaataja määramine", "Vastutus paigaldise käidu eest", "Käidukava koostamine ja hoidmine", "Kontrollid ja hooldus koos käiduteenusega"],
   order: ORDER_DEFAULT, contact: { name: "Evgeny Emeliyanov", role: "Käiduosakonna juht", email: "evgeny@eservice.ee", phone: "+372 512 3014" } },
 { id: "S08", slug: "mootelabor", facts: [["i-award", "Akrediteeritud", "alates 2003, L121"], ["i-sun", "Päikesejaamad", "akrediteering alates 2022"], ["i-gauge", "Kaablid ja trafod", "teimid ja rikkekoha otsimine"]], group: "too", icon: "i-gauge", name: "Mõõtelabor ja audit",
   lead: "Akrediteeritud mõõtelabor alates 2003. aastast (Eesti Akrediteerimiskeskus, L121).",
   problem: "Elektripaigaldise ohutus tuleb mõõtmistega tõendada või kaabli ja seadme rike kiiresti üles leida.",
   forWho: ["Eramute ja korterelamute omanikud", "Ehitajad", "Päikesejaamade omanikud", "Võrgu- ja tööstusettevõtted"],
   includes: ["Elektripaigaldiste kontrollmõõtmised", "Päikeseelektrisüsteemide mõõtmine (akrediteeritud alates 2022)", "Võrguparameetrite ja valgustiheduse mõõtmine", "Kaablite ja trafode teim", "Kaabli rikkekoha otsimine ja trasseerimine", "Põhjalikud mõõtmised elektripaigaldise auditiks"],
   order: ORDER_DEFAULT, contact: { name: "Ahti Sillat", role: "Mõõtelabori juht", email: "ahti@eservice.ee", phone: "+372 512 3004" } },
 { id: "S09", slug: "raamlepingud", facts: [["i-cal", "Alates 1996", "koostöö Elektrileviga"], ["i-pin", "2 piirkonda", "Lääne-Harjumaa ja Tartumaa"], ["i-tools", "Kogu tsükkel", "projekt, ehitus, hooldus, rike"]], group: "too", icon: "i-hand", name: "Raamlepingud",
   lead: "Oleme Elektrilevi raamlepingu partner Lääne-Harjumaal ja Tartumaal alates 1996. aastast.",
   problem: "Võrgu või paigaldiste töökindlus vajab pikaajalist partnerit, kes teeb projekteerimise, ehituse, hoolduse ja rikketööd.",
   forWho: ["Võrguettevõtted", "Suured tellijad pikaajalise koostöö jaoks"],
   includes: ["Projekteerimistööd võrgus", "Elektriehitustööd", "Hooldustööd", "Rikketööd 24/7"],
   order: ORDER_DEFAULT, contact: { name: "Priit Paltmann", role: "Võrguhoolduse osakonna juht", email: "raam@eservice.ee", phone: "+372 512 3002" } }
];
SERVICES.push({ id: "S10", slug: "tuulepargid", group: "too", icon: "i-wind", name: "Tuuleparkide hooldus",
  lead: "Hooldame tuuleparkide elektripaigaldisi ja hoiame need töös ööpäev läbi.",
  problem: "Tuulepargi tootlus sõltub sellest, et elektripaigaldis töötab katkestusteta ja rike kõrvaldatakse kiiresti.",
  forWho: ["Tuuleparkide omanikud ja arendajad", "Energiaettevõtted"],
  includes: ["Tuulepargi elektripaigaldise käit ja hooldus", "Alajaamade ja kaabelliinide hooldus", "Kontrollmõõtmised", "Rikete kõrvaldamine 24/7"],
  order: ORDER_DEFAULT, facts: [["i-wind", "Tuulepargid", "elektripaigaldise hooldus"], ["i-zap", "24/7", "rikete kõrvaldamine"], ["i-cal", "Alates 1996", "käidukorraldus"]],
  contact: { name: "Evgeny Emeliyanov", role: "Käiduosakonna juht", email: "evgeny@eservice.ee", phone: "+372 512 3014" } });
SERVICES.splice(SERVICES.findIndex(s => s.slug === "kait-ja-hooldus") + 1, 0, { id: "S11", slug: "rikketood", group: "too", icon: "i-zap", name: "Rikketööd 24/7",
  lead: "Rikke korral aitame ööpäev läbi. Kiireim tee abini on operatiivtelefon +372 512 3001.",
  problem: "Elekter on ära, seade või kaabel on rikkis või olukord on ohtlik ja abi on vaja kohe.",
  forWho: ["Eraisikud", "Ettevõtted", "Kinnisvara omanikud ja haldurid", "Avalik sektor"],
  includes: ["Rikete väljaselgitamine ja kõrvaldamine", "Kaabli rikkekoha otsimine ja trasseerimine (kaablilabor)", "Rikkis seadmete ja paigaldiste taastamine", "Ajutise toite lahendused, sh ajutised alajaamad"],
  order: [["Helistage 24/7", "Operatiivtelefon +372 512 3001 on kiireim kanal."], ["Selgitame olukorra", "Täpsustame rikke ja ohutuse."], ["Tuleme kohale", "Brigaad tuleb objektile."], ["Kõrvaldame rikke", "Taastame toite ja anname teada, mis juhtus."]],
  facts: [["i-zap", "24/7", "operatiivne valmisolek"], ["i-gauge", "Kaablilabor", "rikkekoha otsimine"], ["i-gear", "350+", "käiduobjekti üle Eesti"]],
  contact: { name: "Operatiivtelefon", role: "Rikkeabi 24/7", email: "info@eservice.ee", phone: "+372 512 3001" } });
SERVICES.unshift(...SERVICES.splice(SERVICES.findIndex(s => s.slug === "projekteerimine"), 1)); // projekteerimine alati esimesena
SERVICES.forEach(s => { s.notIncluded = s.notIncluded || []; s.duration = s.duration || ""; }); // 6 küsimuse malli väljad (sisu täidab teenuse omanik)
const SVC = Object.fromEntries(SERVICES.map(s => [s.slug, s]));
const GROUPS = { ehitus: "Ehitame ja paigaldame", too: "Hoiame töös" };

const COUNTIES = ["Harjumaa","Hiiumaa","Ida-Virumaa","Jõgevamaa","Järvamaa","Läänemaa","Lääne-Virumaa","Põlvamaa","Pärnumaa","Raplamaa","Saaremaa","Tartumaa","Valgamaa","Viljandimaa","Võrumaa","Mitu maakonda"];
const SOUTH = ["Tartumaa","Jõgevamaa","Põlvamaa","Valgamaa","Viljandimaa","Võrumaa"];

/* ===== OTSUSTUSTABEL (PAKUTUD – ettevõte ei ole veel kinnitanud) =====
   when: tingimus; route: esimene sobiv reegel määrab saaja; cc: kõik sobivad lisatakse koopiasse */
const o = (...pairs) => pairs.map(([v, l]) => ({ v, l }));
const URGENT = { type: "info", tone: "hot", text: "Kui elekter on praegu ära või olukord on ohtlik, helistage 24/7 operatiivtelefonil. Vorm ei ole kiireim kanal." };
const CLT = { id: "cl_type", text: "Kes on tellija?", type: "choice", opts: o(["eraisik","Eraisik"],["ettevote","Ettevõte"],["avalik","Korteriühistu või avalik sektor"]) }; // kõigil teenustel
const FLOW = {
 elektritood: { q: [ CLT,
   { id: "el_type", text: "Millist elektritööd vajate?", type: "choice", opts: o(["sise","Hoone siseelektritööd"],["liin","Kaabel- või õhuliin"],["alajaam","Alajaam"],["liitumine","Uus liitumine või võimsuse muutus"],["rike","Rike või avarii"],["muu","Midagi muud"]) },
   { id: "el_urgent", text: "Kas elektrivarustus on praegu katkenud või on olukord ohtlik?", type: "choice", when: { q: "el_type", in: ["rike"] }, opts: o(["kohe","Jah, abi on vaja kohe"],["plaan","Ei, töö saab planeerida"]) },
   { id: "el_info", ...URGENT, when: { q: "el_urgent", in: ["kohe"] } },
   { id: "el_building", text: "Mis tüüpi hoonega on tegu?", type: "choice", when: { q: "el_type", in: ["sise"] }, opts: o(["eramu","Eramu"],["korter","Korterelamu"],["ari","Äri- või büroohoone"],["tootmine","Tootmis- või laohoone"],["avalik","Avalik hoone"]) },
   { id: "el_stage", text: "Kas tegu on uusehituse või olemasoleva hoonega?", type: "choice", when: { q: "el_type", in: ["sise"] }, opts: o(["uus","Uusehitus"],["reno","Renoveerimine"],["laiendus","Olemasoleva paigaldise laiendus"]) },
   { id: "el_voltage", text: "Millise pingega on töö?", type: "choice", when: { q: "el_type", in: ["liin","alajaam","liitumine"] }, opts: o(["madal","Madalpinge (kuni 1 kV)"],["kesk","Kesk- või kõrgepinge (üle 1 kV)"],["eitea","Ei tea"]) },
   { id: "el_project", text: "Kas tööde projekt on olemas?", type: "choice", when: { q: "el_type", not: ["rike"] }, opts: o(["jah","Jah"],["ei","Ei, vajame ka projekteerimist"],["eitea","Ei tea"]) } ],
   route: [ { when: { q: "el_type", in: ["rike"] }, to: "R_KAIT" },
            { when: { q: "loc", in: SOUTH }, to: "R_TARTU" },
            { when: { any: [{ q: "el_type", in: ["alajaam"] }, { q: "el_voltage", in: ["kesk"] }] }, to: "R_ALAJ" },
            { when: { q: "el_type", in: ["sise"] }, to: "R_SISE" },
            { to: "R_EHITUS" } ],
   cc: [ { when: { q: "el_project", in: ["ei"] }, to: "R_PROJ" } ] },
 projekteerimine: { q: [ CLT,
   { id: "pr_type", text: "Mida on vaja projekteerida?", type: "choice", opts: o(["valis","Väliselektrivarustus"],["sise","Siseelektrivarustus"],["valgus","Välis- või sisevalgustus"],["side","Sidevarustus"],["paike","Päikeseelektrijaam"],["laadija","Laadimispunktid"],["servituut","Servituudid ja maaomanikud"]) },
   { id: "pr_voltage", text: "Millise pingega on väliselektrivarustus?", type: "choice", when: { q: "pr_type", in: ["valis"] }, opts: o(["madal","Madalpinge (kuni 1 kV)"],["kesk","Kesk- või kõrgepinge (üle 1 kV)"],["eitea","Ei tea"]) },
   { id: "pr_stage", text: "Mis etapis on objekt?", type: "choice", when: { q: "pr_type", not: ["servituut"] }, opts: o(["idee","Idee või eelprojekt"],["luba","Ehitusloa taotlemine"],["pohi","Põhiprojekt"],["too","Tööprojekt"],["eitea","Ei tea"]) },
   { id: "pr_build", text: "Kas soovite pärast projekti ka ehitustöid?", type: "choice", when: { q: "pr_type", not: ["servituut"] }, opts: o(["jah","Jah"],["ei","Ei"],["hiljem","Otsustame hiljem"]) } ],
   route: [ { to: "R_PROJ" } ],
   cc: [ { when: { q: "pr_build", in: ["jah"] }, to: "R_EHITUS" } ] },
 paikesejaamad: { q: [
   { id: "pv_client", text: "Kes on tellija?", type: "choice", opts: o(["eraisik","Eraisik"],["ettevote","Ettevõte"],["kyhistu","Korteriühistu"],["avalik","Avalik sektor või muu"]) },
   { id: "pv_grid", text: "Kas hoone või kinnistu on elektrivõrguga ühendatud?", type: "choice", opts: o(["jah","Jah"],["ei","Ei, vajan võrguta (off-grid) lahendust"]) },
   { id: "pv_place", text: "Kuhu jaam tuleks?", type: "choice", opts: o(["katus","Katusele"],["maa","Maapinnale"],["eitea","Ei tea"]) },
   { id: "pv_size", text: "Kui suurt jaama kaalute?", type: "choice", opts: o(["s15","Kuni 15 kW"],["s50","15–50 kW"],["s1000","50 kW – 1 MW"],["big","Üle 1 MW"],["eitea","Ei tea"]) },
   { id: "pv_battery", text: "Kas soovite koos jaamaga ka akusüsteemi?", type: "choice", opts: o(["jah","Jah"],["ei","Ei"],["eitea","Ei tea"]) } ],
   route: [ { when: { all: [{ q: "pv_size", in: ["s1000","big"] }, { q: "pv_client", not: ["eraisik"] }] }, to: "R_ARIK" }, { to: "R_SOLAR" } ],
   cc: [] },
 akusysteemid: { q: [
   { id: "bat_client", text: "Kes on tellija?", type: "choice", opts: o(["eraisik","Eraisik"],["ettevote","Ettevõte"]) },
   { id: "bat_pv", text: "Kas objektil on päikesejaam?", type: "choice", opts: o(["jah","Jah"],["plaan","Ei, planeerime koos akuga"],["ei","Ei"]) },
   { id: "bat_goal", text: "Mis on aku peamine eesmärk?", type: "choice", opts: o(["varu","Varutoide katkestuste ajaks"],["saast","Kokkuhoid börsihinna abil"],["sagedus","Tulu sagedusturult"],["mitu","Mitu eesmärki"]) },
   { id: "bat_fuse", text: "Kui suur on objekti peakaitse?", type: "choice", opts: o(["ge","3×25 A või suurem"],["lt","Väiksem kui 3×25 A"],["eitea","Ei tea"]) },
   { id: "bat_info", type: "info", tone: "note", text: "Aku eeldab vähemalt 3×25 A peakaitset ja mikrotootja liitumist. Saatke päring siiski: vaatame üle, mida tuleks liitumises muuta.", when: { q: "bat_fuse", in: ["lt"] } } ],
   route: [ { to: "R_SOLAR" } ], cc: [] },
 autolaadijad: { q: [ CLT,
   { id: "ev_place", text: "Kuhu laadija tuleb?", type: "choice", opts: o(["eramu","Eramu"],["korter","Korterelamu"],["firma","Ettevõte või kontor"],["avalik","Avalik laadimine"]) },
   { id: "ev_count", text: "Mitu laadijat on vaja?", type: "choice", opts: o(["1","Üks"],["2-5","2–5"],["5+","Rohkem kui 5"]) },
   { id: "ev_power", text: "Millist laadimist vajate?", type: "choice", when: { q: "ev_place", in: ["firma","avalik"] }, opts: o(["ac","Tavalaadija (AC)"],["dc","Kiirlaadija (DC)"],["eitea","Ei tea"]) },
   { id: "ev_charger", text: "Kas laadija seade on juba olemas?", type: "choice", opts: o(["jah","Jah, vajan ainult paigaldust"],["ei","Ei, vajan ka laadijat"],["eitea","Ei tea"]) } ],
   route: [ { to: "R_EV" } ],
   cc: [ { when: { q: "ev_power", in: ["dc"] }, to: "R_PROJ" } ] },
 "kait-ja-hooldus": { q: [ CLT,
   { id: "km_need", text: "Mida vajate?", type: "choice", opts: o(["leping","Pikaajalist käidulepingut"],["hooldus","Ühekordset hooldust või kontrolli"],["rike","Abi rikke korral praegu"]) },
   { id: "km_info", ...URGENT, when: { q: "km_need", in: ["rike"] } },
   { id: "km_type", text: "Millise paigaldisega on tegu?", type: "choice", when: { q: "km_need", not: ["rike"] }, opts: o(["mp","Madalpinge, peakaitse kuni 100 A"],["mp100","Madalpinge, peakaitse üle 100 A"],["kp","Kõrgepinge"],["pv","Päikeseelektrijaam"],["eitea","Ei tea"]) },
   { id: "km_count", text: "Mitu objekti see puudutab?", type: "choice", when: { q: "km_need", in: ["leping"] }, opts: o(["1","Üks"],["2-10","2–10"],["10+","Rohkem kui 10"]) } ],
   route: [ { to: "R_KAIT" } ], cc: [] },
 jarelevaataja: { q: [ CLT,
   { id: "jv_type", text: "Millisele paigaldisele on järelevaatajat vaja?", type: "choice", opts: o(["mp100","Madalpinge, peakaitse üle 100 A"],["kp","Kõrgepinge"],["pv","Päikeseelektrijaam"],["muu","Muu või ei tea"]) },
   { id: "jv_now", text: "Kas paigaldisel on praegu järelevaataja?", type: "choice", opts: o(["ei","Ei"],["vahetus","Jah, soovime vahetada"],["eitea","Ei tea"]) },
   { id: "jv_plan", text: "Kas käidukava on olemas?", type: "choice", opts: o(["jah","Jah"],["ei","Ei"],["eitea","Ei tea"]) } ],
   route: [ { to: "R_KAIT" } ], cc: [] },
 mootelabor: { q: [ CLT,
   { id: "ml_type", text: "Millist mõõtmist või teimi vajate?", type: "choice", opts: o(["kontroll","Paigaldise kontrollmõõtmine"],["pv","Päikeseelektrijaama mõõtmine"],["kaabel","Kaabliteim või rikkekoha otsimine"],["trafo","Trafo või jaotusseadme teim"],["valgus","Valgustiheduse mõõtmine"],["audit","Elektripaigaldise audit"]) },
   { id: "ml_obj", text: "Millist paigaldist mõõdame?", type: "choice", when: { q: "ml_type", in: ["kontroll"] }, opts: o(["ajutine","Ajutine paigaldis või kilp"],["eramu","Eramu või korterelamu ühispaigaldis"],["suur","Äri-, tootmis- või avalik hoone"]) },
   { id: "ml_urgent", text: "Kas tegu on avariiga?", type: "choice", when: { q: "ml_type", in: ["kaabel","trafo"] }, opts: o(["plaan","Ei, töö on planeeritud"],["avarii","Jah, seade või kaabel on rikkis"]) },
   { id: "ml_info", ...URGENT, when: { q: "ml_urgent", in: ["avarii"] } },
   { id: "ml_voltage", text: "Millise pingega kaabel või seade on?", type: "choice", when: { q: "ml_type", in: ["kaabel","trafo"] }, opts: o(["madal","Madalpinge"],["kesk","Kesk- või kõrgepinge"],["eitea","Ei tea"]) } ],
   route: [ { when: { q: "ml_urgent", in: ["avarii"] }, to: "R_KAIT" }, { to: "R_LAB" } ],
   cc: [ { when: { q: "ml_urgent", in: ["avarii"] }, to: "R_LAB" } ] },
 raamlepingud: { q: [
   { id: "rl_who", text: "Keda esindate?", type: "choice", opts: o(["vork","Võrguettevõtet"],["firma","Ettevõtet, kes soovib raamlepingut"],["muu","Muud organisatsiooni"]) },
   { id: "rl_scope", text: "Milliseid töid leping hõlmaks?", type: "choice", opts: o(["hooldus","Hooldus- ja rikketööd"],["ehitus","Ehitus- ja projekteerimistööd"],["koik","Mõlemad"]) } ],
   route: [ { when: { q: "rl_who", in: ["vork"] }, to: "R_VORK" }, { when: { q: "rl_scope", in: ["hooldus"] }, to: "R_KAIT" }, { to: "R_INFO" } ], cc: [] },
 rikketood: { q: [ CLT,
   { id: "rk_now", text: "Kas elekter on praegu ära või on olukord ohtlik?", type: "choice", opts: o(["kohe","Jah, abi on vaja kohe"],["plaan","Ei, rike tuleb kõrvaldada lähiajal"]) },
   { id: "rk_info", ...URGENT, when: { q: "rk_now", in: ["kohe"] } },
   { id: "rk_type", text: "Mis on rikkis?", type: "choice", opts: o(["hoone","Hoone elektrisüsteem või kilp"],["kaabel","Kaabel või õhuliin"],["alajaam","Alajaam või trafo"],["pv","Päikesejaam või laadija"],["muu","Muu või ei tea"]) } ],
   route: [ { to: "R_KAIT" } ], cc: [ { when: { q: "rk_type", in: ["kaabel"] }, to: "R_LAB" } ] }, // PAKUTUD
 tuulepargid: { q: [ CLT,
   { id: "tp_need", text: "Mida vajate?", type: "choice", opts: o(["epc","Tuulepargi ehitus (EPC)"],["om","Hooldus ja käit (O&M)"],["muu","Midagi muud"]) },
   { id: "tp_size", text: "Mitut tuulikut see puudutab?", type: "choice", opts: o(["1","Üks"],["2-10","2–10"],["10+","Rohkem kui 10"],["eitea","Ei tea"]) } ],
   route: [ { when: { q: "tp_need", in: ["om"] }, to: "R_KAIT" }, { to: "R_EHITUS" } ], cc: [] }, // PAKUTUD
 abi: { q: [
   { id: "help_desc", text: "Kirjeldage lühidalt, mida vajate", type: "text", req: true, min: 10, ph: "Nt vajame majale uut elektriühendust ja ei tea, kust alustada." },
   { id: "help_who", text: "Kes on tellija?", type: "choice", opts: o(["eraisik","Eraisik"],["ettevote","Ettevõte"],["avalik","Avalik sektor"]) } ],
   route: [ { to: "R_INFO" } ], cc: [] }
};
const COMMON = [
  { id: "loc", text: "Kus objekt asub?", type: "select", opts: COUNTIES.map(c => ({ v: c, l: c })) },
  { id: "time", text: "Millal sooviksite tööga alustada?", type: "choice", opts: o(["kohe","Esimesel võimalusel"],["3k","1–3 kuu jooksul"],["hiljem","Hiljem"],["eitea","Ei tea veel"]) },
  { id: "desc", text: "Lisainfo ja failid", type: "text", req: false, ph: "Objekti aadress, mahud, tähtajad või muu oluline (valikuline)", files: true }
];
const HELP = { slug: "abi", name: "Vajan abi teenuse valikul", id: "S00" };


/* ===== KAASNEVAD TEENUSED (PAKUTUD – vajab kinnitust) ===== */
const RELATED = {
  elektritood:      [["projekteerimine","Kui tööde projekt puudub"],["mootelabor","Kontrollmõõtmised enne üleandmist"],["kait-ja-hooldus","Valminud paigaldise käit ja hooldus"]],
  projekteerimine:  [["elektritood","Ehitustööd projekti järgi"],["paikesejaamad","Päikesejaama rajamine"],["autolaadijad","Laadimispunktide paigaldus"]],
  paikesejaamad:    [["akusysteemid","Toodangu salvestamine ja varutoide"],["kait-ja-hooldus","Jaama käit ja hooldus 24/7"],["mootelabor","DC/AC mõõtmised"]],
  akusysteemid:     [["paikesejaamad","Aku koos päikesejaamaga"],["projekteerimine","Lahendus ja load"]],
  autolaadijad:     [["projekteerimine","Kiirlaadijate ja suuremate lahenduste projekt"],["elektritood","Liitumise või võimsuse muutus"],["mootelabor","Nõuetekohasuse audit"]],
  "kait-ja-hooldus":[["jarelevaataja","Järelevaataja määramine"],["mootelabor","Korralised kontrollmõõtmised"]],
  jarelevaataja:    [["kait-ja-hooldus","Käit ja hooldus 24/7"],["mootelabor","Kontrollmõõtmised ja audit"]],
  mootelabor:       [["kait-ja-hooldus","Leitud puuduste kõrvaldamine ja hooldus"],["elektritood","Remont- ja ümberehitustööd"]],
  raamlepingud:     [["kait-ja-hooldus","Hooldus- ja rikketööd"],["elektritood","Ehitustööd"]],
  rikketood:        [["kait-ja-hooldus","Käit ja hooldus 24/7"],["mootelabor","Kaabli rikkekoha otsimine"]],
  tuulepargid:      [["kait-ja-hooldus","Käit ja hooldus 24/7"],["mootelabor","Kontrollmõõtmised ja audit"]]
};
// kaasnevate teenuste järjekord: projekteerimine → ehitus → mõõtmised/audit → käit
const REL_RANK = { projekteerimine: 0, elektritood: 1, paikesejaamad: 1, akusysteemid: 1, autolaadijad: 1, tuulepargid: 1, mootelabor: 2, "kait-ja-hooldus": 3, rikketood: 3, jarelevaataja: 3, raamlepingud: 3 };
const relSort = r => r.slice().sort((a, b) => (REL_RANK[a[0]] ?? 9) - (REL_RANK[b[0]] ?? 9));
function extraQ(svc) {
  const r = relSort(RELATED[svc] || []).filter(([s]) => SERVICES.includes(SVC[s])); if (!r.length) return null;
  return { id: "extra", text: "Kas soovite pakkumust ka nendele teenustele?", type: "multi", req: false,
    hint: "Valikuline. Sageli tellitakse need koos teenusega „" + SVC[svc].name + "“.",
    opts: r.map(([s, why]) => ({ v: s, l: SVC[s].name, sub: why })) };
}

/* ===== LOOGIKA (puhas, testitav) ===== */
function cond(c, a) {
  if (!c) return true;
  if (c.all) return c.all.every(x => cond(x, a));
  if (c.any) return c.any.some(x => cond(x, a));
  const v = a[c.q];
  if (c.in) return v !== undefined && c.in.includes(v);
  if (c.not) return v !== undefined && !c.not.includes(v);
  return true;
}
function questionsFor(svc) { if (!svc) return []; const x = extraQ(svc); return [...FLOW[svc].q, ...(x ? [x] : []), ...(svc === "abi" ? [] : COMMON)]; }
function visibleQs(svc, a) { return questionsFor(svc).filter(q => cond(q.when, a)); }
function stepList(svc, a) { return svc ? ["svc", ...visibleQs(svc, a).map(q => q.id), "contact", "summary"] : ["svc"]; }
function prune(svc, a) { // eemaldab vastused, mis ei kuulu enam valitud harusse
  let changed = true;
  while (changed) { changed = false;
    const keep = new Set(visibleQs(svc, a).map(q => q.id));
    for (const k of Object.keys(a)) if (!keep.has(k)) { delete a[k]; changed = true; } }
  if (Array.isArray(a.extra)) { const ok = (RELATED[svc] || []).filter(([s]) => SERVICES.includes(SVC[s])).map(x => x[0]); a.extra = a.extra.filter(v => ok.includes(v)); if (!a.extra.length) delete a.extra; }
  return a;
}
function routeFor(svc, a) {
  const f = FLOW[svc]; const r = f.route.find(x => cond(x.when, a));
  const extraTo = (a.extra || []).map(s => FLOW[s].route.find(x => !x.when).to);
  const cc = [...new Set([...f.cc.filter(x => cond(x.when, a)).map(x => x.to), ...extraTo])].filter(x => x !== r.to);
  return { to: r.to, cc };
}
function svcName(slug) { return slug === "abi" ? HELP.name : SVC[slug].name; }
function svcId(slug) { return slug === "abi" ? HELP.id : SVC[slug].id; }
function labelOf(q, v) { if (q.type === "text") return v; if (Array.isArray(v)) return v.map(x => labelOf(q, x)).join(", "); const x = (q.opts || []).find(x => x.v === v); return x ? x.l : v; }
function buildPayload(F) {
  const qs = visibleQs(F.svc, F.a).filter(q => q.type !== "info" && F.a[q.id] !== undefined && F.a[q.id] !== "" && !(Array.isArray(F.a[q.id]) && !F.a[q.id].length));
  const r = routeFor(F.svc, F.a);
  return { key: F.key, service: { id: svcId(F.svc), slug: F.svc, name: svcName(F.svc) }, startedFrom: F.from || "üldvorm",
    answers: qs.map(q => ({ qid: q.id, question: q.text, value: F.a[q.id], label: labelOf(q, F.a[q.id]) })),
    files: (F.files || []).slice(), contact: { ...F.c },
    recipient: { to: r.to, cc: r.cc }, createdAt: new Date().toISOString() };
}
function emailText(p) {
  const R = RECIPIENTS[p.recipient.to];
  const lines = [`Saaja: ${R.person} <${R.email}>`];
  if (p.recipient.cc.length) lines.push("Koopia: " + p.recipient.cc.map(k => `${RECIPIENTS[k].person} <${RECIPIENTS[k].email}>`).join(", "));
  lines.push(`Teema: Uus päring ${p.id || ""} · ${p.service.name}`, "", `Teenus: ${p.service.name} (${p.service.id})`, `Alustatud: ${p.startedFrom}`, "");
  p.answers.forEach(x => lines.push(`${x.question}\n  → ${x.label}`));
  if (p.files.length) lines.push("", "Failid: " + p.files.join(", "));
  const c = p.contact;
  lines.push("", "KONTAKT", `Nimi: ${c.name}`, c.company ? `Ettevõte: ${c.company}` : null, `E-post: ${c.email}`, c.phone ? `Telefon: ${c.phone}` : null, `Eelistab: ${c.pref === "tel" ? "telefoni" : "e-posti"}`);
  return lines.filter(x => x !== null).join("\n");
}

/* ===================== INGLISE KEEL =====================
   EN_SEED = algne ingliskeelne sisu (tõlkinud Claude, vajab turunduse ülevaatust).
   FLOW_EN = vormi küsimused ja vastused inglise keeles. TERMS = terminibaas (pakutud). */
const TERMS = [
  ["käit", "operation"], ["käidukorraldus", "operation management"], ["käidukava", "operation plan"],
  ["järelevaataja", "electrical supervisor"], ["elektripaigaldis", "electrical installation"], ["alajaam", "substation"],
  ["liitumine", "grid connection"], ["peakaitse", "main fuse"], ["mikrotootja", "microproducer"],
  ["mõõtelabor", "measurement laboratory"], ["kontrollmõõtmine", "inspection measurement"], ["raamleping", "framework agreement"],
  ["madalpinge", "low voltage"], ["keskpinge", "medium voltage"], ["kõrgepinge", "high voltage"], ["rikketelefon", "24/7 fault line"],
  ["päikesejaam", "solar power plant"], ["akusüsteem", "battery system"], ["autolaadija", "EV charger"], ["servituut", "easement"]
];
const ORDER_EN = [["You send a request", "Your answers go straight to the person responsible for the service."], ["We clarify the need", "The responsible person contacts you and inspects the site if needed."], ["You receive an offer", "The offer states the scope of work and the price."], ["We do the work", "Once agreed, we carry out the work and hand over the required documents."]];
const EN_SEED = {
  elektritood: { name: "Electrical works", lead: "We have been doing electrical works since 1992: from the socket to the power grid.",
    problem: "Your site needs a new grid connection, a cable or overhead line, a substation or building electrical works, and you want one contractor to do it all.",
    forWho: ["Builders and developers", "Building owners and managers", "Industrial and retail companies", "Grid operators"],
    includes: ["Underground cable lines, joints and line relocation", "Replacing overhead lines with underground cables", "Package and indoor substations, their renovation and temporary substations", "Overhead lines: self-supporting cables, bare and covered conductors, poles", "Electrical installation in new and renovated buildings", "Cable laboratory: fault location, route tracing and medium-voltage cable testing"],
    order: ORDER_EN, facts: [["All voltage levels", "from the socket to the grid"], ["Since 1992", "experience in electrical works"], ["Cable laboratory", "fault location and testing"]], role: "Head of Construction" },
  projekteerimine: { name: "Design", lead: "We design electrical networks and installations as well as communication networks.",
    problem: "Construction, a grid connection or a permit requires an electrical or communications design and agreements with landowners.",
    note: "Our design department has nearly ten full-time designers; for larger projects we bring in additional capacity.",
    forWho: ["Developers and builders", "Building owners", "Developers of solar plants and charging infrastructure", "Grid operators"],
    includes: ["External power supply designs", "Interior power supply designs", "Outdoor and indoor lighting designs", "Communications designs", "Design of solar power plants and charging points", "Easement agreements and negotiations with landowners"],
    order: ORDER_EN, facts: [["All voltage levels", "electrical networks and installations"], ["~10 designers", "full-time team"], ["Easements", "negotiations with landowners"]], role: "Head of Design" },
  paikesejaamad: { name: "Solar power plants", lead: "We build rooftop and ground-mounted solar plants and off-grid solutions.",
    problem: "You want to generate your own electricity, reduce energy and network charges and sell the surplus to the grid.",
    forWho: ["Private individuals", "Companies", "Apartment associations", "Owners of off-grid buildings"],
    includes: ["Grid connection application", "Design with yield simulation and payback calculation", "Construction and required documentation", "Off-grid solutions with batteries", "Maintenance, DC/AC measurements and 24/7 operation management"],
    order: [["Grid connection", "We apply for the grid connection."], ["Design", "We prepare the design, yield simulation and payback calculation."], ["Offer and contract", "You receive a comparable offer and we sign the contract."], ["Construction and documents", "We build the plant and submit the required documents."]],
    facts: [["Payback calculation", "with yield simulation"], ["Off-grid too", "for buildings without a grid connection"], ["24/7 operation", "maintenance and measurements"]], role: "Solar and battery team" },
  akusysteemid: { name: "Battery systems", lead: "Batteries for energy management: autonomy, savings and income from the flexibility market.",
    problem: "You want to depend less on the grid, use cheaper spot-price electricity and be protected during outages.",
    note: "Requirement: the site is connected to the grid at least as a microproducer and the main fuse is at least 3×25 A.",
    forWho: ["Private individuals", "Companies", "Solar plant owners"],
    includes: ["Battery systems of various power and capacity", "Design up to permitting, and installation", "Control according to market conditions", "Participation in the frequency reserve market through our partner Markedroid"],
    order: ORDER_EN, facts: [["Backup power", "during outages"], ["Spot price", "storing cheap electricity"], ["Frequency market", "income from grid balancing"]], role: "Battery systems" },
  autolaadijad: { name: "EV chargers", lead: "We install electric vehicle chargers at homes, offices and public locations.",
    problem: "You need a home or business charger, or public charging infrastructure, together with design and electrical works.",
    forWho: ["Homeowners", "Apartment associations", "Companies and offices", "Public charging providers"],
    includes: ["Consultation and needs analysis", "Design", "Electrical works and installation", "Fast chargers up to 400 kW for business customers", "Configuration, final inspection and, if needed, a compliance audit"],
    order: [["Consultation", "We clarify the need and the options."], ["Design", "We prepare the solution."], ["Installation", "We carry out the electrical works and install the charger."], ["Configuration and support", "We configure and test, and provide warranty and support."]],
    facts: [["Up to 400 kW", "fast chargers for business customers"], ["Full service", "from design to support"], ["Since 1992", "experience in electrical works"]], role: "Charging solutions team" },
  "kait-ja-hooldus": { name: "Operation and maintenance 24/7", lead: "We keep electrical installations running around the clock. We have provided operation management since 1996.",
    problem: "Your electrical installation must operate correctly and safely, and in case of a fault you need fast help.", note: "We monitor more than 350 sites across Estonia.",
    forWho: ["Property owners and managers", "Industrial and retail companies", "Solar plant owners", "Public sector"],
    includes: ["Switching, control, inspection and maintenance", "Preparing the operation plan", "24/7 operational service", "Fault repair"],
    order: ORDER_EN, facts: [["24/7", "operational service"], ["350+", "sites across Estonia"], ["Since 1996", "operation management"]], role: "Head of Operations" },
  jarelevaataja: { name: "Electrical supervisor service", lead: "We take responsibility for supervising the operation of your electrical installation.",
    problem: "The owner must appoint a supervisor for category I installations, low-voltage installations with a main fuse above 100 A and all high-voltage installations.",
    forWho: ["Property owners and managers", "Industrial companies", "Owners of high-voltage installations"],
    includes: ["Appointing a certified supervisor", "Responsibility for operating the installation", "Preparing and maintaining the operation plan", "Inspections and maintenance together with the operation service"],
    order: ORDER_EN, facts: [["Certified", "supervisor with a competence certificate"], ["Our responsibility", "for operating the installation"], ["Operation plan", "prepared and maintained"]], role: "Head of Operations" },
  mootelabor: { name: "Measurement laboratory and audit", lead: "Accredited measurement laboratory since 2003 (Estonian Accreditation Centre, L121).",
    problem: "The safety of an electrical installation must be proven by measurements, or a cable or equipment fault must be found quickly.",
    forWho: ["Owners of houses and apartment buildings", "Builders", "Solar plant owners", "Grid and industrial companies"],
    includes: ["Inspection measurements of electrical installations", "Measurement of solar power systems (accredited since 2022)", "Grid parameter and illuminance measurements", "Cable and transformer testing", "Cable fault location and route tracing", "Comprehensive measurements for an electrical installation audit"],
    order: ORDER_EN, facts: [["Accredited", "since 2003, L121"], ["Solar plants", "accredited since 2022"], ["Cables and transformers", "testing and fault location"]], role: "Head of Measurement Laboratory" },
  rikketood: { name: "Fault repair 24/7", lead: "In case of a fault we help around the clock. The fastest way to get help is our operations line +372 512 3001.",
    problem: "The power is out, equipment or a cable has failed, or the situation is dangerous and help is needed now.",
    forWho: ["Private individuals", "Companies", "Property owners and managers", "Public sector"],
    includes: ["Fault diagnosis and repair", "Cable fault location and route tracing (cable laboratory)", "Restoring failed equipment and installations", "Temporary power solutions, incl. temporary substations"],
    order: [["Call 24/7", "The operations line +372 512 3001 is the fastest channel."], ["We assess the situation", "We clarify the fault and safety."], ["We come to the site", "A crew comes to the site."], ["We repair the fault", "We restore power and tell you what happened."]],
    facts: [["24/7", "operational readiness"], ["Cable laboratory", "fault location"], ["350+", "sites across Estonia"]], role: "24/7 fault assistance" },
  raamlepingud: { name: "Framework agreements", lead: "We have been Elektrilevi's framework agreement partner in West Harju County and Tartu County since 1996.",
    problem: "The reliability of your network or installations needs a long-term partner for design, construction, maintenance and fault repair.",
    forWho: ["Grid operators", "Large clients seeking long-term cooperation"], includes: ["Network design", "Electrical construction", "Maintenance", "Fault repair"],
    order: ORDER_EN, facts: [["Since 1996", "cooperation with Elektrilevi"], ["2 regions", "West Harju and Tartu County"], ["Full cycle", "design, construction, maintenance, faults"]], role: "Head of Network Maintenance" },
  tuulepargid: { name: "Wind farm maintenance", lead: "We maintain wind farm electrical installations and keep them running around the clock.",
    problem: "A wind farm's output depends on its electrical installation running without interruption and faults being fixed quickly.",
    forWho: ["Wind farm owners and developers", "Energy companies"], includes: ["Operation and maintenance of the wind farm electrical installation", "Maintenance of substations and cable lines", "Inspection measurements", "Fault repair 24/7"],
    order: ORDER_EN, facts: [["Wind farms", "electrical installation maintenance"], ["24/7", "fault repair"], ["Since 1996", "operation management"]], role: "Head of Operations" }
};
const REL_EN = { // seotud teenuste põhjendused
  "Kui tööde projekt puudub": "If there is no design yet", "Kontrollmõõtmised enne üleandmist": "Inspection measurements before handover", "Valminud paigaldise käit ja hooldus": "Operation and maintenance of the finished installation",
  "Ehitustööd projekti järgi": "Construction according to the design", "Päikesejaama rajamine": "Building a solar plant", "Laadimispunktide paigaldus": "Installing charging points",
  "Toodangu salvestamine ja varutoide": "Storing production and backup power", "Jaama käit ja hooldus 24/7": "Plant operation and maintenance 24/7", "DC/AC mõõtmised": "DC/AC measurements",
  "Aku koos päikesejaamaga": "Battery together with a solar plant", "Lahendus ja load": "Solution and permits", "Kiirlaadijate ja suuremate lahenduste projekt": "Design for fast chargers and larger solutions",
  "Liitumise või võimsuse muutus": "Grid connection or capacity change", "Nõuetekohasuse audit": "Compliance audit", "Järelevaataja määramine": "Appointing a supervisor",
  "Korralised kontrollmõõtmised": "Periodic inspection measurements", "Käit ja hooldus 24/7": "Operation and maintenance 24/7", "Kontrollmõõtmised ja audit": "Inspection measurements and audit",
  "Leitud puuduste kõrvaldamine ja hooldus": "Fixing defects found and maintenance", "Remont- ja ümberehitustööd": "Repair and reconstruction works", "Hooldus- ja rikketööd": "Maintenance and fault repair", "Ehitustööd": "Construction works", "Kaabli rikkekoha otsimine": "Cable fault location"
};
const GROUPS_EN = { ehitus: "We build and install", too: "We keep it running" };
const FLOW_EN = {
  el_type: ["What electrical work do you need?", { sise: "Building electrical works", liin: "Cable or overhead line", alajaam: "Substation", liitumine: "New grid connection or capacity change", rike: "Fault or emergency", muu: "Something else" }],
  el_urgent: ["Is the power currently out or is the situation dangerous?", { kohe: "Yes, I need help now", plaan: "No, the work can be planned" }],
  el_building: ["What type of building is it?", { eramu: "Private house", korter: "Apartment building", ari: "Commercial or office building", tootmine: "Production or warehouse building", avalik: "Public building" }],
  el_stage: ["Is it a new building or an existing one?", { uus: "New construction", reno: "Renovation", laiendus: "Extension of an existing installation" }],
  el_voltage: ["What is the voltage level?", { madal: "Low voltage (up to 1 kV)", kesk: "Medium or high voltage (above 1 kV)", eitea: "Don't know" }],
  el_project: ["Is there a design for the works?", { jah: "Yes", ei: "No, we also need design", eitea: "Don't know" }],
  pr_type: ["What needs to be designed?", { valis: "External power supply", sise: "Interior power supply", valgus: "Outdoor or indoor lighting", side: "Communications", paike: "Solar power plant", laadija: "Charging points", servituut: "Easements and landowners" }],
  pr_voltage: ["What is the voltage level of the external power supply?", { madal: "Low voltage (up to 1 kV)", kesk: "Medium or high voltage (above 1 kV)", eitea: "Don't know" }],
  pr_stage: ["What stage is the project at?", { idee: "Idea or preliminary design", luba: "Applying for a building permit", pohi: "Basic design", too: "Working design", eitea: "Don't know" }],
  pr_build: ["Would you also like the construction works after the design?", { jah: "Yes", ei: "No", hiljem: "We'll decide later" }],
  pv_client: ["Who is the customer?", { eraisik: "Private individual", ettevote: "Company", kyhistu: "Apartment association", avalik: "Public sector or other" }],
  pv_grid: ["Is the building or property connected to the grid?", { jah: "Yes", ei: "No, I need an off-grid solution" }],
  pv_place: ["Where would the plant be?", { katus: "On the roof", maa: "On the ground", eitea: "Don't know" }],
  pv_size: ["What size of plant are you considering?", { s15: "Up to 15 kW", s50: "15–50 kW", s1000: "50 kW – 1 MW", big: "Over 1 MW", eitea: "Don't know" }],
  pv_battery: ["Would you also like a battery system with the plant?", { jah: "Yes", ei: "No", eitea: "Don't know" }],
  bat_client: ["Who is the customer?", { eraisik: "Private individual", ettevote: "Company" }],
  bat_pv: ["Is there a solar plant on site?", { jah: "Yes", plaan: "No, we are planning it together with the battery", ei: "No" }],
  bat_goal: ["What is the main purpose of the battery?", { varu: "Backup power during outages", saast: "Savings using the spot price", sagedus: "Income from the frequency market", mitu: "Several purposes" }],
  bat_fuse: ["What is the size of the main fuse?", { ge: "3×25 A or larger", lt: "Smaller than 3×25 A", eitea: "Don't know" }],
  bat_info: ["A battery requires a main fuse of at least 3×25 A and a microproducer connection. Send the request anyway: we will check what needs to change in the connection.", {}],
  ev_place: ["Where will the charger be installed?", { eramu: "Private house", korter: "Apartment building", firma: "Company or office", avalik: "Public charging" }],
  ev_count: ["How many chargers do you need?", { "1": "One", "2-5": "2–5", "5+": "More than 5" }],
  ev_power: ["What kind of charging do you need?", { ac: "Standard charger (AC)", dc: "Fast charger (DC)", eitea: "Don't know" }],
  ev_charger: ["Do you already have the charger?", { jah: "Yes, I only need installation", ei: "No, I also need the charger", eitea: "Don't know" }],
  km_need: ["What do you need?", { leping: "A long-term operation contract", hooldus: "One-off maintenance or inspection", rike: "Help with a fault right now" }],
  km_type: ["What kind of installation is it?", { mp: "Low voltage, main fuse up to 100 A", mp100: "Low voltage, main fuse above 100 A", kp: "High voltage", pv: "Solar power plant", eitea: "Don't know" }],
  km_count: ["How many sites does it cover?", { "1": "One", "2-10": "2–10", "10+": "More than 10" }],
  jv_type: ["Which installation needs a supervisor?", { mp100: "Low voltage, main fuse above 100 A", kp: "High voltage", pv: "Solar power plant", muu: "Other or don't know" }],
  jv_now: ["Does the installation currently have a supervisor?", { ei: "No", vahetus: "Yes, we want to change", eitea: "Don't know" }],
  jv_plan: ["Is there an operation plan?", { jah: "Yes", ei: "No", eitea: "Don't know" }],
  ml_type: ["What measurement or test do you need?", { kontroll: "Inspection measurement of an installation", pv: "Solar plant measurement", kaabel: "Cable test or fault location", trafo: "Transformer or switchgear test", valgus: "Illuminance measurement", audit: "Electrical installation audit" }],
  ml_obj: ["Which installation do we measure?", { ajutine: "Temporary installation or switchboard", eramu: "Private house or common installation of an apartment building", suur: "Commercial, industrial or public building" }],
  ml_urgent: ["Is it an emergency?", { plaan: "No, the work is planned", avarii: "Yes, the equipment or cable is faulty" }],
  ml_voltage: ["What is the voltage of the cable or equipment?", { madal: "Low voltage", kesk: "Medium or high voltage", eitea: "Don't know" }],
  rl_who: ["Whom do you represent?", { vork: "A grid operator", firma: "A company seeking a framework agreement", muu: "Another organisation" }],
  rl_scope: ["What works would the agreement cover?", { hooldus: "Maintenance and fault repair", ehitus: "Construction and design", koik: "Both" }],
  rk_now: ["Is the power out right now or is the situation dangerous?", { kohe: "Yes, I need help now", plaan: "No, the fault should be repaired soon" }],
  rk_type: ["What has failed?", { hoone: "Building electrical system or switchboard", kaabel: "Cable or overhead line", alajaam: "Substation or transformer", pv: "Solar plant or charger", muu: "Other or don't know" }],
  tp_need: ["What do you need?", { epc: "Wind farm construction (EPC)", om: "Maintenance and operation (O&M)", muu: "Something else" }],
  tp_size: ["How many turbines are involved?", { "1": "One", "2-10": "2–10", "10+": "More than 10", eitea: "Don't know" }],
  cl_type: ["Who is the customer?", { eraisik: "Private individual", ettevote: "Company", avalik: "Apartment association or public sector" }],
  help_desc: ["Briefly describe what you need", {}], help_who: ["Who is the customer?", { eraisik: "Private individual", ettevote: "Company", avalik: "Public sector" }],
  loc: ["Where is the site?", { "Mitu maakonda": "Several counties" }],
  time: ["When would you like to start?", { kohe: "As soon as possible", "3k": "Within 1–3 months", hiljem: "Later", eitea: "Not sure yet" }],
  desc: ["Additional information and files", {}],
  extra: ["Would you also like an offer for these services?", {}],
  URGENT: ["If the power is out or the situation is dangerous, call our 24/7 operations line. The form is not the fastest channel.", {}]
};
const UI = {
  et: {},
  en: { cta: "Request a quote", hotline: "24/7 fault line", services: "Services", about: "About us", contact: "Contact", call247: "Call 24/7",
    step: "Step", service: "Service", change: "Change", back: "← Back", next: "Next →", send: "Send request", sending: "Sending…", retry: "Try again",
    svcQ: "Which service is your request about?", help: "I need help choosing a service", helpSub: "Describe your need in your own words",
    contactQ: "How can we contact you?", name: "Name", company: "Company", optional: "(optional)", email: "Email", phone: "Phone", pref: "Preferred contact method",
    consent: "I agree that E-Service AS processes my data to respond to my request.", privacy: "Privacy policy", review: "Review your request", answers: "Answers",
    selected: "Selected service", routed: "Your request will be routed to", copy: "copy", none: "Not needed", doneT: "Request received", doneId: "Request ID",
    doneP: "Your request has reached our system and will be forwarded to the person responsible. For urgent help call 24/7:", newReq: "New request", home: "Home",
    errSvc: "Choose a service or “I need help choosing a service”.", errName: "Enter your name.", errEmail: "Enter a valid email address.", errPhone: "Check the phone number.",
    errPhonePref: "If you prefer phone, enter a phone number.", errConsent: "Consent is required to send the request.", errChoice: "Choose one answer.", errCounty: "Choose a county.",
    errDesc: n => `Describe your need in at least ${n} characters.`, failT: "The request could not be sent.", failP: "Your answers are kept. Try again or call +372 670 1066.",
    needNow: "Need help right now?", callNow: "Call +372 512 3001", contForm: "You can still continue with the form if you also want to send a written request.",
    pickCounty: "Choose a county", filesL: "Add files", filesH: "(drawings, PDF; max", added: "Added", extraHint: "Optional. These are often ordered together with",
    emailPref: "Email", telPref: "Phone", org: "Organisation", errOrg: "Enter the organisation name.", errCompany: "Enter the company name.", errPhoneReq: "Enter a phone number.", faultLine: "Fault or emergency? Call 24/7:", ctaT: "Let’s talk about your project", ctaP: "Request a quote at the top of the page or call us.", phHelp: "e.g. We need a new grid connection for a house and don't know where to start.", phDesc: "Site address, quantities, deadlines or anything else important (optional)", career: "", fileTooBig: (n, mb) => `“${n}” is too large (max ${mb} MB).` }
};

/* ===== Avaldatud sisu (haldusest) ===== */
const CONTENT_FIELDS = ["name", "lead", "problem", "note", "forWho", "includes", "notIncluded", "order", "duration", "facts", "related", "contact"];
const clone = x => JSON.parse(JSON.stringify(x));
const ALL_SERVICES = SERVICES.slice(); // haldus näeb kõiki; SERVICES = avalikud (live)
const DEFAULT_RELATED = clone(RELATED);
function defaultContent(slug) {
  const s = SVC[slug]; const out = {};
  CONTENT_FIELDS.forEach(f => { out[f] = clone(f === "related" ? (DEFAULT_RELATED[slug] || []) : (s[f] ?? "")); });
  return out;
}
const DEFAULTS = {};
ALL_SERVICES.forEach(s => { DEFAULTS[s.slug] = defaultContent(s.slug); });
/** map: slug -> avaldatud sisu; live: slug -> kas avalik (puudumisel avalik) */
function applyContent(map, live) {
  for (const s of ALL_SERVICES) {
    const p = map && map[s.slug]; if (!p) continue;
    CONTENT_FIELDS.forEach(f => {
      if (f === "related") RELATED[s.slug] = (p.related || []).filter(x => SVC[x[0]] && x[0] !== s.slug);
      else if (p[f] !== undefined) s[f] = clone(p[f]);
    });
    if (!s.notIncluded) s.notIncluded = [];
    if (!s.duration) s.duration = "";
    if (!RELATED[s.slug] || !RELATED[s.slug].length) delete RELATED[s.slug];
  }
  if (live) { SERVICES.length = 0; ALL_SERVICES.forEach(s => { if (live[s.slug] !== false) SERVICES.push(s); }); }
}

/* ===== Abifunktsioonid ===== */
/** Nimeväljad: iga nimeosa suure algustähega (Mari-Liis Tamm, Jaan O'Neill). */
const nameCase = s => String(s || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("et").replace(/(^|[\s\-'’])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase("et"));
const CLIENT_Q = ["cl_type", "pv_client", "bat_client", "help_who", "rl_who"]; // küsimused, kus klient valib eraisiku/ettevõtte
function clientType(a) { const v = CLIENT_Q.map(k => (a || {})[k]).find(Boolean); return !v ? null : v === "eraisik" ? "private" : ["ettevote", "firma", "vork"].includes(v) ? "company" : "org"; }
const IMPLY = { el_project: { ei: "projekteerimine" } }; // valik → eelvalitud lisateenus
const ROLE_EN = { R_EHITUS: "Construction department", R_ALAJ: "Substations project manager", R_SISE: "Building electrical works project manager", R_TARTU: "Tartu unit", R_PROJ: "Design department", R_SOLAR: "Solar and batteries", R_ARIK: "Business development", R_EV: "EV chargers", R_KAIT: "Operations department", R_LAB: "Measurement laboratory", R_VORK: "Network maintenance department", R_INFO: "General enquiries" };
/** Tõlge: eestikeelne tekst või UI.en[k], kui keel on "en". */
const tr = (lang, et, k, ...a) => { if (lang !== "en") return et; const v = UI.en[k]; return v === undefined ? et : typeof v === "function" ? v(...a) : v; };

/* ===== Kontroll (sama reegel brauseris ja serveris) ===== */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+\d][\d\s-]{5,}$/;
const LIMITS = { text: 4000, name: 200, company: 200, email: 254, phone: 40 };
/** Kontakt: nimi, e-post ja telefon kohustuslikud; ettevõtte/organisatsiooni nimi kohustuslik, kui tellija pole eraisik. */
function contactErrors(c, a, lang) {
  const e = {}; c = c || {};
  const T = (et, k, ...x) => tr(lang, et, k, ...x);
  if (!c.name || !String(c.name).trim()) e.c_name = T("Sisestage nimi.", "errName");
  else if (String(c.name).length > LIMITS.name) e.c_name = T("Nimi on liiga pikk.", "errName");
  if (!EMAIL_RE.test(c.email || "") || String(c.email).length > LIMITS.email) e.c_email = T("Sisestage korrektne e-posti aadress.", "errEmail");
  if (!c.phone) e.c_phone = T("Sisestage telefoninumber.", "errPhoneReq");
  else if (!PHONE_RE.test(c.phone) || String(c.phone).length > LIMITS.phone) e.c_phone = T("Kontrollige telefoninumbrit.", "errPhone");
  const ct = clientType(a);
  if (ct && ct !== "private" && !String(c.company || "").trim()) e.c_company = ct === "org" ? T("Sisestage organisatsiooni nimi.", "errOrg") : T("Sisestage ettevõtte nimi.", "errCompany");
  if (c.company && String(c.company).length > LIMITS.company) e.c_company = T("Nimi on liiga pikk.", "errCompany");
  if (!c.consent) e.c_consent = T("Päringu saatmiseks on vaja nõusolekut.", "errConsent");
  return e;
}
function answerError(q, v, lang) {
  const T = (et, k, ...x) => tr(lang, et, k, ...x);
  if (!q || q.type === "info") return null;
  if (q.type === "text") {
    if (v !== undefined && typeof v !== "string") return "Vigane vastus.";
    if (v && v.length > LIMITS.text) return "Tekst on liiga pikk.";
    if (q.req && (!v || v.length < (q.min || 1))) return T(`Kirjeldage vajadust vähemalt ${q.min || 1} tähemärgiga.`, "errDesc", q.min || 1);
    return null;
  }
  if (q.type === "multi") {
    if (v === undefined) return null;
    if (!Array.isArray(v) || v.some(x => !q.opts.some(o => o.v === x))) return "Vigane valik.";
    return null;
  }
  if (v === undefined || v === "") return q.type === "select" ? T("Valige maakond.", "errCounty") : T("Valige üks vastus.", "errChoice");
  if (!q.opts.some(o => o.v === v)) return "Vigane valik.";
  return null;
}
function validateAll(svc, a, c, lang) { // kogu päringu kontroll enne salvestamist
  const errs = {};
  if (!svc || !(svc === "abi" || (SVC[svc] && FLOW[svc] && SERVICES.includes(SVC[svc])))) { errs.svc = tr(lang, "Valige teenus.", "errSvc"); return errs; }
  for (const q of visibleQs(svc, a)) { const m = answerError(q, a[q.id], lang); if (m) errs[q.id] = m; }
  Object.assign(errs, contactErrors(c, a, lang));
  return errs;
}

return { ORG, RECIPIENTS, SERVICES, ALL_SERVICES, SVC, GROUPS, GROUPS_EN, COUNTIES, SOUTH, FLOW, FLOW_EN, COMMON, HELP, RELATED, REL_EN, REL_RANK, relSort, DEFAULTS, CONTENT_FIELDS,
  EN_SEED, ORDER_EN, TERMS, UI, ROLE_EN, IMPLY, CLIENT_Q, clientType, nameCase, tr,
  extraQ, cond, questionsFor, visibleQs, stepList, prune, routeFor, svcName, svcId, labelOf, buildPayload, emailText,
  applyContent, defaultContent, contactErrors, answerError, validateAll, LIMITS };
});
