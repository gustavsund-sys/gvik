# ZoneGolf – drift, säkerhet och Firestore-budget

ZoneGolf är en separat spelform på Pay & Play. Övriga banor och det vanliga scorekortet ändras inte. Servern använder samma Firebase Authentication som The Tee Club. Funktionen är avstängd tills administratören valt riktiga GPS-zoner och publicerat konfigurationen i `zone-admin.html`. Fiktiva testkoordinater används aldrig i produktion.

## Arkitektur

Klienter anropar en autentiserad HTTPS callable Cloud Function, `zoneGolf`, i europe-west1. Inga klienter har direkt åtkomst till ZoneGolf-samlingarna. Behörighet kontrolleras mot verifierat Firebase-ID och serverns grupp/markörstilldelning. Servern returnerar en begränsad projektion: spelaren får sina incheckningar; i nya ronder får markören poängträdet först när spelaren avslutat hålet. Redan startade ronder behåller det tidigare protokollet. Administratören kan granska hela gruppen.

För att nå budgeten lagras en grupps maximalt 36 hål som separata kompakta spelar-/hålposter inuti **ett** transaktionellt gruppdokument. Att göra varje post till ett eget fysiskt Firestore-dokument skulle fördyra återkopplingen och kräva fler läsningar för att atomiskt kontrollera roller, hålbyte och slutförande. Behörighetsseparationen sker i servern och all direkt klientåtkomst nekas i Firestore Rules. Detta är ett medvetet avsteg från en dokumentstruktur med ett fysiskt dokument per spelare och hål. Vid framtida större grupper ska dokumentgräns, transaktionskonflikter och kostnaden för en uppdelning mätas på nytt.

- Spelarens GPS-incheckningar skrivs omedelbart som oföränderliga händelser. Markören gör inga registreringar under hålets gång utan verifierar hela slagföljden efter avslut. Manuella kompletteringar sparas separat.
- Varje framgångsrik spelåtgärd gör en transaktion med en dokumentläsning och en dokumentuppdatering. Idempotenskvittot skrivs atomiskt i samma dokument, inte i en separat samling. Klienten skriver inte poäng direkt.
- Korrigeringar markeras och motiveras, de raderar inte ursprungliga slaghändelser. Slaghändelser och GPS-historik är låsta efter respektive roll låst sin registrering.
- En regel-/zonversion låses vid start och läses med gruppdokumentet. Klienten får alla nio statiska hål en gång vid start/anslutning och behåller dem i minnet. Därefter räcker versionsnumret. Omladdning hämtar en ny korrekt snapshot.
- Ingen kontinuerlig GPS-lagring eller periodisk polling. Den befintliga privata sociala lyssnaren signalerar endast viktiga statusövergångar, inte varje slag. GPS hämtas endast vid tee och efter ett slag. En öppen kartvy hämtar den befintliga kartkonfigurationen en gång och har ingen vegetation-lyssnare.
- Gruppdokumentets stora fält (GPS, händelser, konfiguration, kvitton och audit) är undantagna standardindex. Dokumentet begränsas till 700 kB JSON och antal händelser/kvittot är begränsat. Firestore-gränsen är 1 MiB per dokument; JSON-storlek är en konservativ spärr, inte en exakt Firestore-mätning.
- Endast helt verifierade tävlingsresultat förs till topplista vid slutet av gruppens runda. Träning visas inte där.
- Servern rensar exakta GPS-händelser efter 30 dagar utan aktivitet; övergivna tävlingsrundor markeras utgångna. Revisionshistorik om resultatkorrigering bevaras. Daglig retention kostar ytterligare läsningar/skrivningar oberoende av spelandet.

## Beräknade Firestore-operationer: normal fyrboll, nio hål

Antaganden: fyra separata konton/enheter, ny grupp, tre GPS-bollpositioner per hål; terminal green, ingen manuell korrigering, inga omförsök. Varje lyckad spelåtgärd gör en grupptransaktion (en läsning och en skrivning).

| Händelse | Läsningar | Skrivningar |
|---|---:|---:|
| Offentlig status, återupptagning utan tidigare grupp | 8 | 0 |
| Skapa + tre anslutningar inkl. profil, konfiguration, medlemspekare och grupp | 16 | 8 |
| Anslutningskvot (tre anslutningar) | 3 | 3 |
| Start inkl. försökskontroll | 6 | 5 |
| Lobbykontroller, klientprofil och initial social lyssnare | 12 | 0 |
| Tee-incheckning | 36 | 36 |
| Bollpositioner | 108 | 108 |
| Bekräfta greenträff eller avsluta hålet | 36 | 36 |
| Godkännande vid nästa tee | 36 | 36 |
| Privata signaler: start (4), hålbyte (24), granskning hål 9 (4), godkänt (35), slut (3) | 70 | 70 |
| Grupphämtning efter signal: start (3), hålbyte (24), granskning hål 9 (4), slut (3) | 34 | 0 |
| Officiell topplista | 0 | 4 |
| **Simulerat totalt före kartan** | **365** | **306** |

Kör `node scripts/test_zone_budget.mjs` från projektroten. Testet kör serverns anropshanterare mot en lokal transaktionsmodell och skickar signalerna till fyra simulerade klienter. De 216 ordinarie spelåtgärderna skriver fortfarande direkt till servern. Testet räknar även läsningar för klientprofil, fyra lobbykontroller och initial anslutning av fyra privata lyssnare. Behörighetsreglerna för profil och notiser läser inga extra dokument. Privata gruppdata hanteras genom Admin SDK. Inga nya lyssnare har tillkommit.

Samma simulering med version 8ef40ee8 gav 449 läsningar och 330 skrivningar. Den äldre budgeten på 452/332 var en uppskattning. Det här är dokumentoperationer i en modell, ingen mätning av faktisk fakturering. En kartläsning per spelare ger 369/306. Eventuella återanslutningar, nya försök, extra kartladdningar, topplistefrågor, korrigeringar och administration tillkommer. Exempelvis ger en ytterligare debiterad läsning per spelare och hål 36 extra läsningar. Nätverk, funktionskörning, lagring och schemalagd rensning ingår inte i antalet.

Vid hål 1–8 kommer markörens automatiska avisering vid det gemensamma hålbytet. Då får varje telefon sin vanliga behörighetsfiltrerade vy. Hål 9 skickar fortfarande separata aviseringar. En vanlig godkänd hålpoäng levereras direkt som en liten del av mottagarens privata meddelande, utan positioner eller namn. En räknare per mottagare gör att missade meddelanden, korrigeringar och rollbyten utlöser en ny grupphämtning. Vid kort skärmlås under spel får den befintliga notislyssnaren vara kvar i upp till två minuter för att undvika återanslutning. Operativsystemet kan ändå bryta anslutningen. Ingen ny GPS- eller grupphämtning startas i bakgrunden av denna lyssnare.

Topplistan använder ett sammansatt index med förberäknade period-, klass-, tävlings- och personfilter. Varje uttrycklig fråga läser högst 100 matchande resultatrader (minst en debiterad läsning om tomt). Inga periodvisa aggregeringsskrivningar behövs: samtliga filter lagras i samma slutliga resultatrad. De fyra skrivningarna i rundbudgeten förblir oförändrade. Topplista, administration och retention är separat från rundbudgeten.

## Test

`cd functions && npm test` testar både det äldre protokollets 324 och de senare protokollens 180 respektive 216 spelåtgärder över 36 spelarhål, skippad incheckning, oberoende rollprojektion, GPS-validering och spårbara korrigeringar. Enhetsproven använder syntetiska koordinater och ingen produktionsdatabas. En faktisk mobiltestrunda med fyra verifierade testkonton behövs före publik öppning. Mobil GPS kan manipuleras och markörer kan samarbeta; varken GPS eller serverlogik är ett absolut bevis för bollposition.

## Zonförslaget från banans markeringar

Den publika bankonfigurationen för Pay & Play (revision 1798018645745) innehåller 18 teeområden, åtta markerade fairways, nio greener, bunkrar samt alla nio längdaxlar. `scripts/build_zone_polygon_draft.py` använder källpolygonerna för att skapa en sammanhängande fairwayzon på 200 p på par 4 och par 5. På par 3 finns endast green och foregreen. Green är exakt den markerade greenpolygonen (500 p). Foregreen (450 p, icke-terminal) är en 4 m utvidgning av green, minus själva greenen, markerade hinder, andra håls ytor och eventuella tidigare foregreenytor. Foregreen har företräde mot egen fairway; motsvarande yta tas bort från fairway. Det nya utkastet innehåller 20 zoner, inklusive polygoner med innergräns. Tee är fortsatt en cirkel med 20 m radie.

Servern använder polygonernas koordinater både för zonval och för GPS-osäkerhet mot polygonkanter, inklusive innergränser. Vid en exakt gemensam gränslinje gäller den högre poängen. Foregreen avslutar inte utmaningen. Gamla sparade cirkelrundor är kompatibla med den nya motorn. Inga extra Firestore-läsningar eller skrivningar tillkommer, men den statiska geometrin är större.

`dist/zone-preview.html` visar alla nio hål med polygoner på den befintliga Cesium-kartan, poäng, avstånd och granskningsnoteringar. `zone-admin.html` kan läsa in förslaget i ett osparat utkast och redigera enskilda polygonhörn. Ändringar av delade kanter måste granskas på båda sidor. Om en avstängd, sparad cirkelkonfiguration har de ursprungliga 45 zon-ID:na visas det nya polygonförslaget som osparat utkast. Ingen sparad konfiguration skrivs över automatiskt. Den avstängda standardkonfigurationen innehåller polygonförslaget om inget sparat dokument finns. Administratören måste granska och spara innan spelet öppnas.

### Spelgruppsinbjudningar

Nya gruppkoder består av sex slumpade tecken ur ett alfabet med 32 tecken (32⁶ möjliga koder). Servern kontrollerar kollisioner i transaktionen och försöker med en ny kod vid behov. Tidigare 16-teckens hexkoder accepteras fortfarande. Verifierade konton begränsas till 10 anslutningsförsök per fast tiominutersfönster. Räknaren ligger i serverns privata `zonegolf_join_limits`-samling, separat från medlemskap så att misslyckade anslutningar inte kan återställa den. Varje försök inom kvoten kostar en extra Firestore-läsning och skrivning (transaktionsomförsök undantagna); nekade försök över kvoten kostar en läsning. Inga extra operationer vid slag, GPS-incheckning eller verifiering.

### GPS-mätning i både banguide och ZoneGolf

GPS startar på begäran och avbryts när sidan döljs eller lämnas. Telefonen får upp till 15 sekunder att hitta en första färsk position. Därefter tar mätningen normalt 2–5 sekunder. Tidigt stopp kräver minst tre tidsmässigt åtskilda och stabila mätningar över minst 1,8 sekunder, högst 4 m rapporterad osäkerhet samt högst 1,5 m avvikelse från centrum och mellan första och sista positionen. I ZoneGolf används hela femsekundersfönstret även när osäkerhetsradien plus en meter når tee- eller zonkanten. Polygonernas innergränser ingår. Ingen position flyttas mot en poängzon.

Den löpande GPS-mätningen ersätter parallella engångsanrop varje sekund. Vid uteblivna uppdateringar tillåts högst två kompletterande anrop med aktiv bevakning. Webbläsare utan bevakning använder sekventiella engångsanrop. En redan påbörjad engångsbegäran kan slutföras av webbläsaren efter avbrott, men dess resultat ignoreras. Värden med dubbla tidsstämplar räknas en gång. Medianfilter, begränsad vikt för enstaka optimistiska mätningar och konservativ uppskattning av osäkerheten används lokalt. Enstaka glesa mätningar accepteras bara vid högst fem meters beräknad osäkerhet. Vanliga banguidens mätningar skickas inte till servern. ZoneGolf skickar endast slutpositionen per explicit registrering, med samma serverkontroller som tidigare. `node scripts/test_gps_adaptive.mjs` testar tidsfönster, reservmätning, hopp, drift och zongränser. Verklig noggrannhet och batteriförbrukning behöver mätas på telefoner utomhus.

### Spelnamn

ZoneGolf har inget separat redigerbart visningsnamn. Klienten hämtar det sparade golfprofilnamnet (`members/{uid}.name`) direkt från profilen en gång när kontot laddas. Servern läser och validerar samma fält vid nytt gruppmedlemskap; ett klientangivet alias ignoreras. Namnet sparas som deltagarens namn i gruppen och i dess eventuella topplisteresultat, så befintliga ronder och tidigare resultat behåller namnet som gällde när deltagaren anslöt. Ingen extra Firestore-läsning per slag eller hål.

### En fairwayzon (nya ronder)
Fairwaydelarna förenas med en faktisk geometrisk union per hål; gemensamma innergränser försvinner, men separata ytor, hålrum och bunkrar som redan exkluderats bevaras. Enbart par 4/5: första slagets fairwayträff ger 200 p; senare fairwayträffar 0 p. Par 3 har bara green och foregreen. Servern normaliserar äldre sparade zonkonfigurationer inför nya ronder och adminredigering. Påbörjade ronder behåller sin befintliga poäng- och geometrisnapshot.


## GPS-bonus och granskning i efterhand

Nya grupper har protokollmarkören flowV2. Vid oberoende godkänd komplett GPS-slagföljd tillkommer 50 poäng per hål (max 450 per nio hål); en korrigerad zon ändrar inte i sig bonusen, men ett manuellt tillagt eller kompletterat slag tar bort den. Ingen bonus i träning. Enbart GPS-mätning kan inte bevisa komplett slagföljd: markörens intyg krävs. Om en GPS-mätning inte når servern kan markören komplettera ordinarie poäng. Gamla ronder behåller sina regler och topplistor; separata topplistefilter för regelversionerna.

Green kräver explicit bekräftelse. Spelaren kan mäta samma boll igen; den första råa GPS-posten arkiveras, inte kastas. När samtliga aktiva spelare låst hålet går gruppen vidare, och markörens ännu ej godkända tidigare hål ligger kvar som en granskningskö. Officiell slutpoäng visas först efter alla nödvändiga granskningar. Korrigeringar kräver skäl och sparas med historik. Vid nätfel sparas enbart kvitto-ID i sessionen; klienten kontrollerar först serverns kvitto innan nytt försök. Offline läggs inga påstådda GPS-koordinater i tävlingsresultatet. Enstaka uppdateringar vid återgång till aktiv flik eller återställd anslutning kan medföra extra läsningar.


## Aktuellt protokoll: manuellt zonval (manual-zones-v1)

Nya ronder i samtliga spellägen har `manualPositions=true`. Äldre påbörjade ronder behåller sin snapshot och tidigare GPS-flöde. Spelaren (eller den som styr flera spelare på samma mobil) verifierar GPS-positionen en gång vid något av de kontrollerade spelarnas valda teeområden på hål 1. Servern verifierar färskhet, noggrannhet och avstånd. Bara den verifierade incheckningsstatusen sparas; inga GPS-koordinater behövs i nya rundor. Denna incheckning är inte ett bevis för var bollen ligger. Användarens val är en deklaration, inte en GPS-mätning.

Varje registrering innehåller hålnummer, spelar-ID, förväntat slagnummer, aktivt zon-ID (eller null), och ett unikt kvitto-ID. Servern auktoriserar registreringen, beräknar poäng från rundans regler och HCP och sparar den omedelbart i samma transaktion. Green låser hålet direkt; det går även att avsluta efter minst ett registrerat slag. Hela gruppen går vidare när alla aktiva spelare är klara. Markören granskar hela avslutade hål och kan korrigera tävlingsresultat enligt befintliga regler; mästerskapens ändringar hanteras fortsatt av klubben. Spelarens ursprungliga tävlingsregistreringar är oförändrade vid markörkorrigering. I vanlig träning kan man ångra och redigera egna/administrerade hål. GPS-bonus på 50 p gäller inte nya ronder; tidigare ranking är tillgänglig via Tidigare poängregler.

Kostnadstest: `node scripts/test_zone_budget.mjs` kör callable-serverns normala flöde och klientens riktade notifieringar mot en operation-räknande minnesdatabas. Fyra separata konton, nio hål, tre registreringar per spelare och hål samt 36 markörgodkännanden ger **297 läsningar och 238 skrivningar** inklusive initiala hämtningar, lobby, försöksregistrering, topplista och notifieringar (70 signaler, 34 extra gruppvyer, 35 lokala scoreuppdateringar). Tidigare protokoll gav 365/306. Transaktionsomförsök, extra manuella uppdateringar och andra ovanliga händelser tillkommer. Detta är en deterministisk beräkning via riktig programlogik, inte uppmätt produktionstrafik. Ingen kontinuerlig GPS, ingen ny realtidslyssnare.
