REGATTA TRACKER v27

PROMJENE U v27
- Ispravljena GPS karta: prijavljeni brod bez trenutačne GPS pozicije više ne ruši prikaz čitanjem lat/lng vrijednosti iz null objekta.
- Startna i ciljna linija obrađuju se neovisno; nedostatak koordinata cilja više ne blokira bilježenje starta.
- Službeno vrijeme starta iz unosa regate koristi se za sve brodove pri prikazu starta i izračunu vremena do cilja.
- Korigirani poredak računa se samo za brodove koji imaju upisan odgovarajući ToT/TCC, ToD ili ručni faktor.
- Ikone jedrilica na početnoj, GPS i Replay karti okreću se prema GPS smjeru kretanja; kada GPS heading nedostaje, smjer se procjenjuje iz uzastopnih pozicija.
- Dijeljenje lokacije dobilo je vidljiv status čekanja GPS signala i aktivnog dijeljenja, uz promjenu izgleda tipke.
- Uklonjena je velika crvena globalna traka za JavaScript pogreške; pogreške se bilježe u konzoli, a konkretan uzrok null GPS pozicije je zaštićen.
- Service Worker predmemorija podignuta je na v27.

PROVJERA
JavaScript datoteke provjerene su s node --check, a ZIP arhiva provjerena je testom integriteta. Nije provedeno stvarno testiranje na Android uređaju, GPS prijenosu ili Firebase projektu; te provjere treba napraviti nakon objave.

REGATTA TRACKER – UPUTE

1. OTVARANJE
- Raspakiraj ZIP mapu.
- Otvori mapu u VS Codeu.
- Pokreni stranicu preko Live Server ekstenzije (preporučeno).
- Za javnu objavu možeš koristiti GitHub Pages.

2. ŠTO JE UKLJUČENO
- Početna stranica s pregledom regata i brodova.
- Unos regate: naziv, klub, klasa, datum, vrijeme, start, cilj, koordinate i međutočke/bove.
- Prijava broda i kormilara.
- Popis regata i prijavljenih brodova.
- GPS karta s dijeljenjem lokacije mobitelom.
- Administracija za pregled i brisanje podataka.

3. VAŽNO – LOKALNI I ONLINE RAD
Bez Firebase konfiguracije podaci se spremaju samo u localStorage preglednika. U tom slučaju vrijedi sljedeće:
- Podaci nisu zajednički između različitih uređaja ili preglednika.
- GPS pozicija neće biti vidljiva drugim korisnicima.
Za zajedničke podatke i stvarni GPS prijenos uživo potrebno je povezati Firebase.

4. FIREBASE POSTAVLJANJE
A) Otvori https://console.firebase.google.com/ i napravi projekt.
B) Dodaj Web App i kopiraj Firebase konfiguraciju.
C) Uredi js/firebase-config.js i zamijeni sva polja OVDE_UNESI... stvarnim vrijednostima.
D) U Firebase konzoli izradi Cloud Firestore bazu.
E) Uključi Authentication (preporuka: prijava e-mailom) prije javnog korištenja.
F) Postavi Firestore Security Rules. Nemoj ostaviti bazu javno čitljivu i zapisivu u produkciji.

Kolekcije koje aplikacija koristi:
- races
- boats
- positions

NAPOMENA O GPS-U
- GPS dijeljenje radi preko navigator.geolocation.watchPosition.
- Potrebni su HTTPS i dopuštenje lokacije.
- Stranica mora ostati otvorena dok se šalje lokacija; mobilni preglednici mogu zaustaviti rad u pozadini.
- Za pouzdan tracking na moru potreban je namjenski uređaj/izvor GPS-a i testiranje.
- Ovaj projekt nije navigacijski, sigurnosni ni službeni sustav za praćenje plovila.

5. GITHUB PAGES
GitHub Pages podržava HTTPS, pa nakon objave GPS može raditi uz dopuštenje lokacije. Firebase konfiguraciju moraš unijeti prije objave.

6. DODANO U OVOM IZDANJU
- Tamna/crna tema kroz cijelu aplikaciju.
- Prijava broda: fotografija broda i boja GPS oznake.
- GPS karta: oznake brodova u obliku jedrilice s imenom i brzinom.
- Leaderboard s brzinom i ravnom udaljenošću od vodećeg broda.
- Klik na brod otvara bočni panel s fotografijom i podacima iz prijave.
- Prikaz starta, bova i cilja te automatsko približavanje startu i zatim prikaz cijele rute.

NAPOMENE:
- Koordinate starta, bova i cilja unesi kao decimalne koordinate: latitude, longitude (npr. 43.05, 17.45).
- Zaostatak je ravna udaljenost između GPS pozicije broda i vodećeg broda, a ne izračun napretka po zavojitoj ruti.
- Za stvarni leaderboard između uređaja i dalje je potrebno Firebase povezivanje. Lokalni način rada sprema pozicije samo u isti preglednik.
- Fotografije se smanjuju u pregledniku i spremaju uz podatke broda; za velike flote preporučuje se Firebase Storage.
\n7. BRODOVI I REGATE\n- Brod se registrira samo jednom u prijavnici broda.\n- Kod unosa svake regate organizator bira brodove iz registra; isti brod može sudjelovati na više regata.\n- GPS odašiljač nudi samo brodove odabrane za odabranu regatu.\n- Ruta se crta iz GPS koordinata; ako koordinate nisu unesene, aplikacija pokušava pronaći lokacije prema nazivu putem OpenStreetMap Nominatim usluge. Za točan prikaz preporučuju se decimalne GPS koordinate.\n

NOVE MOGUĆNOSTI U VERZIJI 5
- U prijavi broda i unosu regate možeš odabrati ORC / Open, ORC ili Open.
- Nove klase može dodati korisnik preko polja „Dodaj klasu”; popis se koristi i kod prijave broda i kod unosa regate.
- Ako je Firebase povezan i Firestore pravila dopuštaju čitanje/pisanje kolekcije boatClasses, nove klase vidljive su svim korisnicima.
- Bez Firebase povezivanja klase se spremaju samo u lokalni preglednik.

\nVERZIJA 6 – REZULTATI UŽIVO
- Dodana je stranica rezultati.html i poveznica „Rezultati” u navigaciju.
- Stranica prati Firestore pozicije u stvarnom vremenu preko postojeće watchPositions funkcije.
- Ako regata ima unesene decimalne GPS koordinate cilja, aktivni brodovi se poredaju prema udaljenosti od cilja.
- Ako koordinate cilja nisu unesene, prikazuje se brzina bez tvrdnje da je to plasman.
- GPS lokacija smatra se aktivnom 2 minute od zadnjeg primljenog podatka.
- Poredak po udaljenosti je informativna procjena, nije službeni rezultat regate ni potvrda prolaska ciljem.

VAŽNO ZA VIŠE UREĐAJA
Ova verzija već sadrži Firebase konfiguraciju i koristi Cloud Firestore kada je projekt dostupan. Ipak, ne mogu iz ZIP datoteke provjeriti stanje Firebase projekta, dopuštenja ni Firestore Security Rules. Za dijeljenje između više osoba:
1. Objavi aplikaciju na HTTPS hostingu.
2. U Firebase konzoli provjeri da je Cloud Firestore aktivan i da pravila dopuštaju ovlaštenim korisnicima čitanje/pisanje kolekcija races, boats i positions.
3. Prije javne uporabe uključi Firebase Authentication i ograniči pristup pravilima; nemoj koristiti javna pravila koja svima dopuštaju čitanje i pisanje.
4. Otvori istu objavljenu adresu na više mobitela, odaberi istu regatu i različite prijavljene brodove te pokreni GPS dijeljenje. Stranica rezultata na drugom uređaju trebala bi primati ažuriranja uživo.
5. GPS odašiljač mora ostati otvoren i imati dopuštenje lokacije i internet. Testiraj prije regate.

POPRAVCI U IZDANJU 6 (DODATNO)
- Ako Firestore nije dostupan ili pravila odbiju pristup, stranice se više ne ruše pri učitavanju; aplikacija prelazi na lokalnu pohranu u tom pregledniku.
- U lokalnom načinu rada podaci NISU zajednički između uređaja. Za dijeljenje uživo potrebno je ispraviti Firestore pravila/autentifikaciju.
- GPS karta sada ima rezervni CDN za Leaflet i rezervni poslužitelj kartografskih pločica.
- Ako karta i dalje ne učita, provjeri internetsku vezu i blokatore mrežnih zahtjeva.


V7.1: Vraćena provjerena V6 struktura; Firebase Anonymous Auth učitava se dinamički da ne blokira klase i GPS kartu. Upute su u FIREBASE_V7_1_U_PUTE.txt.


VERZIJA 8 — POPRAVAK FIREBASE SINKRONIZACIJE
- Učitavanje regata, brodova, klasa i GPS pozicija sada zahtijeva uspješnu Firebase anonimnu prijavu i Firestore pristup.
- Greška se više ne skriva tihim prebacivanjem na localStorage; prikazuje se crvena poruka s Firebase kodom greške.
- Pri prvom uspješnom spajanju lokalni zapisi s ovog preglednika kopiraju se u Firestore samo ako dokument još ne postoji. Postojeći cloud dokumenti se ne prepisuju migracijom.
- GPS pozicije primaju se preko Firestore onSnapshot prijenosa uživo.
- Ostale stranice, karta, stilovi, klase i obrasci ostaju iz V7.2.
NAPOMENA: V8 nije moguće potvrditi protiv stvarnog Firebase projekta iz ovog ZIP-a. Nakon objave treba napraviti probni unos na dva uređaja. Firebase pravila moraju dopuštati authenticated korisnicima pristup kolekcijama races, boats, positions i boatClasses.


VERZIJA 9 – NADOGRADNJE
- Klase su svedene na Open, ORC, ORC/Open i Melges 24; dodatne klase i dalje se mogu dodati kroz obrazac. Stari zapis „ORC / Open” ostaje sačuvan u postojećim podacima kako se ne bi mijenjali spremljeni zapisi.
- Dodan je PWA manifest, ikone, service worker i instalacija na početni zaslon. Za instalaciju objaviti na HTTPS.
- Duljina broda može se unositi u metrima ili stopama; pohranjuje se u metrima i prikazuje u obje jedinice.
- U registru brodova dodana su polja za ORC ToT/TCC i ToD premjer. Kod regate bira se obračun stvarnog vremena, ToT, ToD ili ručni faktor.
- Na rezultatima se za regate s premjerom unosi stvarno vrijeme HH:MM:SS, a aplikacija računa korigirano vrijeme i sortira po njemu.
- GPS lokacije se snimaju u kolekciju trackPoints svakih 5 sekundi i dostupni su za pregled na karti. Dodana je stranica Replay s izborom regate/broda, reprodukcijom i premotavanjem.
- Aktivna GPS sesija se pamti pri navigaciji između stranica i ponovno pokreće praćenje u sljedećoj stranici. Mobilni preglednici i dalje mogu zaustaviti geolokaciju kad je aplikacija u pozadini ili je ekran zaključan; za zajamčen background GPS potrebna je izvorna mobilna aplikacija s background location dozvolom.
- Za Firebase je potrebna kolekcija trackPoints; postojeća široka Firestore pravila pokrivaju je, ali ih prije javnog korištenja treba ograničiti.
- ToT se računa kao stvarno vrijeme × TCC/ToT. ToD se računa kao stvarno vrijeme − (ToD sek/NM × duljina rute NM). Uneseni koeficijenti moraju odgovarati premjeru koji propisuje pojedina regata.


VERZIJA 9.1.1 – DORADA NAVIGACIJE
- Dodana je poveznica Replay u navigaciju stranice Rezultati.
- Uklonjene su oznake koje su sadržavale riječ „demo”; objašnjenja o lokalnoj pohrani i sigurnosti su zadržana.

VERZIJA 9.1.2 – POČETNA KARTA I REPLAY NAVIGACIJA
- Na početnu stranicu dodana je Leaflet karta aktivne regate. Aktivna se smatra regata čiji je datum početka danas ili ranije, a datum završetka danas ili kasnije (ako završni datum nije unesen, regata ostaje aktivna).
- Karta početne stranice prati GPS pozicije brodova aktivne regate uživo i prikazuje samo svježe lokacije.
- Dodana je tipka za prikaz karte preko cijelog zaslona.
- Na stranici Replay vraćena je mobilna tipka izbornika i dodana poveznica na Administraciju.
- Uređen je raspored početnih tipki na manjim ekranima kako ne bi ulazile jedna preko druge ili prelazile preko teksta.


VERZIJA 9.1.3 – DODATNE IZMJENE
- Popravljeno brisanje regata i brodova uz jasnu poruku ako Firebase odbije operaciju.
- Brisanje regate uklanja i GPS pozicije i Replay trackPoints povezane s regatom.
- Brisanje broda uklanja njegove reference iz regata, spremljena ciljna vremena i GPS zapise.
- Replay sada prikazuje spremljeni poredak, stvarna vremena i korigirana vremena za odabranu regatu.
- Ako ciljna vremena još nisu spremljena, Replay prikazuje uputu kako ih dodati kroz stranicu Rezultati.


REGATTA TRACKER v9.1.4 – UREĐIVANJE RUTE NA KARTI
- U unosu/uređivanju regate dodana je interaktivna karta.
- Start, cilj i bove mogu se postaviti klikom na kartu.
- Gumb „Moja lokacija” dohvaća GPS koordinate uređaja i postavlja ih za trenutno odabranu vrstu točke.
- Za bovu se može upisati vlastito ime; koordinate se automatski spremaju u polje bove.
- Postavljene točke i linija rute prikazuju se na karti, a postojeće točke učitavaju se pri uređivanju regate.
- Za GPS lokaciju potreban je HTTPS i dopuštenje preglednika.

VERZIJA 23 – REPLAY NADOGRADNJA
- Replay karta ima prikaz preko cijelog ekrana.
- Rezultati se prikazuju kao plutajući panel u gornjem desnom kutu karte.
- Panel se računa prema vremenu odabranom na Replay vremenskoj crti: start/finish statusi i vremena prolaska koriste spremljene startCrossings/finishCrossings.
- Brodovi koji su završili poredani su po vremenu cilja (ili korigiranom vremenu za handicap); brodovi u plovidbi poredani su prema udaljenosti od ciljne linije kada su koordinate ciljne linije dostupne.
- Markeri jedrilica prikazuju oblik broda, smjer, brzinu i ime.
- Kontrole reprodukcije i brzine ostaju dostupne i u prikazu preko cijelog ekrana.


VERZIJA 26 – RUČNI UNOS VREMENA
- Popravljen gubitak fokusa u polju vremena tijekom osvježavanja GPS rezultata.
- Vrijednost unosa, fokus i pozicija kursora čuvaju se pri ponovnom crtanju tablice.
- Ručno unesena vremena čuvaju se lokalno tijekom rada i spremaju u postojeći zapis regate u Firestoreu.
- Provjera formata HH:MM:SS: minute i sekunde moraju biti od 00 do 59; sati mogu biti dulji od 2 znamenke.
- Korigirano vrijeme prikazuje se kao trajanje i ne prelazi pogrešno na 00 nakon 24 sata.
- Promijenjen je naziv Service Worker predmemorije kako bi preglednici preuzeli novu verziju.


VERZIJA 28
- Početna karta prikazuje spremljene tragove brodova, aktivne tragove, start/cilj, bove i povezanu rutu.
- Statusi brodova na kartama odvojeni su od naziva radi čitljivosti.
- Na GPS poretku za regate s premjerom prikazuje se i korigirano vrijeme te se poredak koristi prema dostupnim korigiranim vremenima.
- U tablici rezultata naziv stupca je jasnije označen kao Vrijeme po premjeru.
