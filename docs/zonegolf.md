# ZoneGolf – drift, säkerhet och Firestore-budget

ZoneGolf är en separat spelform på Pay & Play. Övriga banor och det vanliga scorekortet ändras inte. Servern använder samma Firebase Authentication som The Tee Club. Funktionen är avstängd tills administratören valt riktiga GPS-zoner och publicerat konfigurationen i `zone-admin.html`. Fiktiva testkoordinater används aldrig i produktion.

## Arkitektur

Klienter anropar en autentiserad HTTPS callable Cloud Function, `zoneGolf`, i europe-west1. Inga klienter har direkt åtkomst till ZoneGolf-samlingarna. Behörighet kontrolleras mot verifierat Firebase-ID och serverns grupp/markörstilldelning. Servern returnerar en begränsad projektion: spelaren får sina incheckningar, markören sina egna slaghändelser, och sammanställning först efter bådas låsning. Administratören kan granska hela gruppen.

För att nå budgeten lagras en grupps maximalt 36 hål som separata kompakta spelar-/hålposter inuti **ett** transaktionellt gruppdokument. Att göra varje post till ett eget fysiskt Firestore-dokument skulle fördyra återkopplingen och kräva fler läsningar för att atomiskt kontrollera roller, hålbyte och slutförande. Behörighetsseparationen sker i servern och all direkt klientåtkomst nekas i Firestore Rules. Detta är ett medvetet avsteg från en dokumentstruktur med ett fysiskt dokument per spelare och hål. Vid framtida större grupper ska dokumentgräns, transaktionskonflikter och kostnaden för en uppdelning mätas på nytt.

- Slagen skrivs omedelbart som en ny separat händelse med unikt ID, löpnummer, markör och servertid i det kompakta hålet.
- Varje framgångsrik spelåtgärd gör en transaktion med en dokumentläsning och en dokumentuppdatering. Idempotenskvittot skrivs atomiskt i samma dokument, inte i en separat samling. Klienten skriver inte poäng direkt.
- Korrigeringar markeras och motiveras, de raderar inte ursprungliga slaghändelser. Slaghändelser och GPS-historik är låsta efter respektive roll låst sin registrering.
- En regel-/zonversion låses vid start och läses med gruppdokumentet. Klienten får alla nio statiska hål en gång vid start/anslutning och behåller dem i minnet. Därefter räcker versionsnumret. Omladdning hämtar en ny korrekt snapshot.
- Inga automatiska Firestore-lyssnare, periodiska uppdateringar eller kontinuerlig GPS-lagring i spelet. GPS hämtas endast vid tee och efter ett slag. En öppen kartvy hämtar den befintliga kartkonfigurationen en gång och har ingen vegetation-lyssnare.
- Gruppdokumentets stora fält (GPS, händelser, konfiguration, kvitton och audit) är undantagna standardindex. Dokumentet begränsas till 700 kB JSON och antal händelser/kvittot är begränsat. Firestore-gränsen är 1 MiB per dokument; JSON-storlek är en konservativ spärr, inte en exakt Firestore-mätning.
- Endast helt verifierade tävlingsresultat förs till topplista vid slutet av gruppens runda. Träning visas inte där.
- Servern rensar exakta GPS-händelser efter 30 dagar utan aktivitet; övergivna tävlingsrundor markeras utgångna. Revisionshistorik om resultatkorrigering bevaras. Daglig retention kostar ytterligare läsningar/skrivningar oberoende av spelandet.

## Beräknade Firestore-operationer: normal fyrboll, nio hål

Antaganden: fyra enheter, en ny tävlingsgrupp, inga tidigare grupper, tre slag och tre bollincheckningar per spelare/hål, sista incheckningen är slutzon, markören låser därefter och godkänner. Inga avvikelser, nätfel eller omförsök. Spelaren använder manuellt Uppdatera när annan spelare gör klart hålet. Inga direkta klientoperationer för speldata.

| Händelse | Läsningar | Skrivningar |
|---|---:|---:|
| Fyra offentliga statusanrop + återupptagning (saknad grupppekare) | 8 | 0 |
| Skapa grupp + tre anslutningar (konfiguration, medlemspekare, grupp per anrop) | 12 | 8 |
| Start (grupp, regelkonfiguration, fyra försök; grupp och fyra försök skrivs) | 6 | 5 |
| Lobby/startuppdateringar (en kontroll + tre anslutna spelare) | 4 | 0 |
| Tee-incheckning (4 × 9) | 36 | 36 |
| Spelarens GPS-incheckningar (4 × 9 × 3) | 108 | 108 |
| Markörens slag (4 × 9 × 3) | 108 | 108 |
| Markörens låsning (4 × 9) | 36 | 36 |
| Markörens godkännande (4 × 9) | 36 | 36 |
| Hålbyte/slutstatus: tre övriga klienter × nio hål | 27 | 0 |
| Fyra officiella topplisterader (skrivs i sista transaktionen) | 0 | 4 |
| **Totalt** | **381** | **341** |

Med en öppnad befintlig kartvy per enhet tillkommer normalt fyra läsningar (385/341). Regeln för denna publika kartläsning kräver ingen ytterligare dokumentläsning. Callable genom Admin SDK använder IAM, inte klientreglernas dokumentuppslag. Firestore-åtgärderna i transaktionerna är inkluderade; direkta klientoperationer mot ZoneGolf är noll. Dokumentindex undantas där de inte behövs. Beräkningen är inte en faktureringsmätning; automatiska transaktionsomförsök, extra manuella uppdateringar, fel, avvikelser, extra slag, tidigare grupppekare, topplistefrågor, retention, administration och vanlig kontohantering kan öka antalet operationer. Ett hål där spelaren låser manuellt i stället för att nå slutzon tillför en läsning och skrivning. Om alla 36 hål avslutas manuellt blir antalet 417/377 innan kartan: säkerhet prioriteras. Inga registreringskontroller tas bort för att sänka kostnaden.

Topplistan använder ett sammansatt index med förberäknade period-, klass-, tävlings- och personfilter. Varje uttrycklig fråga läser högst 100 matchande resultatrader (minst en debiterad läsning om tomt). Inga periodvisa aggregeringsskrivningar behövs: samtliga filter lagras i samma slutliga resultatrad. De fyra skrivningarna i rundbudgeten förblir oförändrade. Topplista, administration och retention är separat från rundbudgeten.

## Test

`cd functions && npm test` testar 36 spelarhål och 324 spelåtgärder, skippad incheckning, oberoende rollprojektion, GPS-validering och spårbara korrigeringar. Enhetsproven använder syntetiska koordinater och ingen produktionsdatabas. En faktisk mobiltestrunda med fyra verifierade testkonton behövs före publik öppning. Mobil GPS kan manipuleras och markörer kan samarbeta; varken GPS eller serverlogik är ett absolut bevis för bollposition.

## Zonförslaget från banans markeringar

Den publika bankonfigurationen för Pay & Play (revision 1798018645745) innehåller 18 teeområden, åtta markerade fairways, nio greener, bunkrar samt alla nio längdaxlar. `scripts/build_zone_draft.py` tar fram de ursprungliga cirkelpositionerna. `scripts/build_zone_polygon_draft.py` använder dessa och källpolygonerna för att dela fairway i fyra sammanhängande fält (100, 200, 300, 400 p), med raka tvärgränser och de ursprungliga fairwaykanterna. Green är exakt den markerade greenpolygonen (500 p). Foregreen (450 p, icke-terminal) är en 4 m utvidgning av green, minus själva greenen, markerade hinder, andra håls ytor och eventuella tidigare foregreenytor. Foregreen har företräde mot egen fairway; motsvarande yta tas bort från fairwayfälten. Samtliga 54 zoner är polygoner, inklusive polygoner med innergräns. Raka delningslinjer och unionens täckning verifieras vid generering. Den serialiserade geometrin har kontrollerats utan mätbara glapp eller överlapp (numerisk precision). Hål 5 saknar markerad fairway och de fyra förzonerna där är preliminära fält längs längdaxeln, inte verkligt verifierad fairway. Senior-tee är vald och tee är fortsatt en cirkel med 20 m radie.

Servern använder polygonernas koordinater både för zonval och för GPS-osäkerhet mot polygonkanter, inklusive innergränser. Vid en exakt gemensam gränslinje gäller den högre poängen. Foregreen avslutar inte utmaningen. Gamla sparade cirkelrundor är kompatibla med den nya motorn. Inga extra Firestore-läsningar eller skrivningar tillkommer, men den statiska geometrin är större.

`dist/zone-preview.html` visar alla nio hål med polygoner på den befintliga Cesium-kartan, poäng, avstånd och granskningsnoteringar. `zone-admin.html` kan läsa in förslaget i ett osparat utkast och redigera enskilda polygonhörn. Ändringar av delade kanter måste granskas på båda sidor. Om en avstängd, sparad cirkelkonfiguration har de ursprungliga 45 zon-ID:na visas det nya polygonförslaget som osparat utkast. Ingen sparad konfiguration skrivs över automatiskt. Den avstängda standardkonfigurationen innehåller polygonförslaget om inget sparat dokument finns. Administratören måste granska och spara innan spelet öppnas.

### Spelgruppsinbjudningar

Nya gruppkoder består av sex slumpade tecken ur ett alfabet med 32 tecken (32⁶ möjliga koder). Servern kontrollerar kollisioner i transaktionen och försöker med en ny kod vid behov. Tidigare 16-teckens hexkoder accepteras fortfarande. Verifierade konton begränsas till 10 anslutningsförsök per fast tiominutersfönster. Räknaren ligger i serverns privata `zonegolf_join_limits`-samling, separat från medlemskap så att misslyckade anslutningar inte kan återställa den. Varje försök inom kvoten kostar en extra Firestore-läsning och skrivning (transaktionsomförsök undantagna); nekade försök över kvoten kostar en läsning. Inga extra operationer vid slag, GPS-incheckning eller verifiering.

### GPS-mätning i både banguide och ZoneGolf

GPS aktiveras först vid ett aktivt klick, inte när kartan laddas. En första färsk position får starta ett femsekundersfönster (initial signalfångst har 15 sekunders tidsgräns). Webbläsaren kan leverera olika antal positioner; dubbletter med samma tidstämpel räknas bara en gång. Positioner samlas in, filtreras och viktas lokalt. Rapporterad osäkerhet sänks inte artificiellt utifrån antalet mätningar. Målet är minst tre användbara positioner; färre godtas bara vid uppskattad osäkerhet på högst fem meter och stabilitet. Klienten accepterar högst 10 meter, eller en striktare tävlingsgräns. Den befintliga serverkontrollen och tävlingsinställningen för maximal GPS-osäkerhet ändras inte automatiskt. GPS-stöd kan inte garantera oberoende mätningar eller skydd mot förfalskade klientpositioner. Endast den slutliga positionen skickas för respektive ordinarie ZoneGolf-incheckning; den vanliga banguidens GPS-mätning skickas inte till Firebase alls. Ingen extra Firestore-läsning eller skrivning tillkommer. Inga GPS-mätningar sker i bakgrunden.

### Spelnamn

ZoneGolf har inget separat redigerbart visningsnamn. Klienten hämtar det sparade golfprofilnamnet (`members/{uid}.name`) direkt från profilen en gång när kontot laddas. Servern läser och validerar samma fält vid nytt gruppmedlemskap; ett klientangivet alias ignoreras. Namnet sparas som deltagarens namn i gruppen och i dess eventuella topplisteresultat, så befintliga ronder och tidigare resultat behåller namnet som gällde när deltagaren anslöt. Ingen extra Firestore-läsning per slag eller hål.
