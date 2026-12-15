import type { Role } from "@/db/schema";

// Testi della Guida (/guida): poche istruzioni pratiche per sezione, mostrate secondo il ruolo.
// Nei testi i nomi di pulsanti, campi e pagine stanno tra «»: la pagina li mette in evidenza.
// Quando cambia un pulsante o un percorso dell'app, aggiornare anche qui.

export type GuideIcon = "start" | "dashboard" | "dock" | "map" | "owners" | "boats" | "contracts" | "messages" | "weather" | "accounting" | "tariffs" | "settings" | "account" | "help";

export interface GuideSection {
  id: string; // ancora: /guida#id
  title: string;
  icon: GuideIcon;
  roles: Role[];
  purpose: string; // a cosa serve, in una riga
  steps: { title: string; items: string[] }[];
  tips?: string[];
  link?: { href: string; label: string };
}

const ALL: Role[] = ["admin", "ufficio", "banchina"];
const OFFICE: Role[] = ["admin", "ufficio"];
const ADMIN: Role[] = ["admin"];

export const GUIDE: GuideSection[] = [
  {
    id: "primi-passi",
    title: "Primi passi: preparare il porto",
    icon: "start",
    roles: ADMIN,
    purpose: "L'ordine giusto per mettere in funzione l'app la prima volta. Ogni passo serve a quello dopo.",
    steps: [
      {
        title: "In quest'ordine",
        items: [
          "«Impostazioni» → «Porto»: dati della società, aliquota IVA abituale, logo della società di gestione e informativa privacy; «Impostazioni» → «Contratto»: il testo del contratto.",
          "«Impostazioni» → «Categorie»: le classi dei posti per misura (es. fino a 8 m, fino a 10 m…). A ogni categoria corrisponde una riga di prezzi.",
          "«Impostazioni» → «Darsene e posti»: crea le darsene (gli specchi d'acqua del porto), dentro ognuna le sue banchine e i suoi pontili, poi «Aggiungi posti» in serie (es. da A1 ad A20: i numeri da 1 a 9 non hanno lo zero davanti) con categoria e misure. Se la banchina o il pontile è già disegnato sulla pianta, i posti aggiunti dopo ci si dispongono da soli in coda agli altri, sul loro lato.",
          "«Tariffe»: crea il listino dell'anno con i prezzi per categoria, le stagioni, i servizi e le cauzioni.",
          "«Impostazioni» → «Utenti»: aggiungi chi lavora in porto, con il ruolo giusto e una password provvisoria.",
          "«Clienti» → «Importa da Excel»: carica l'elenco dei clienti e delle barche che avete già. Poi crea i contratti.",
        ],
      },
    ],
    tips: [
      "La «Mappa del porto» (foto aerea o base disegnata con i posti sopra) è facoltativa: la mappa funziona anche con lo schema delle darsene.",
      "I testi di contratto e informativa sono modelli: falli controllare dal vostro consulente prima di usarli.",
      "Nell'informativa lascia una riga vuota tra un paragrafo e l'altro e inizia i titoli con il numero («6. Videosorveglianza»): in stampa vanno in grassetto e restano attaccati al loro testo.",
    ],
    link: { href: "/impostazioni", label: "Apri le impostazioni" },
  },
  {
    id: "cruscotto",
    title: "Cruscotto",
    icon: "dashboard",
    roles: OFFICE,
    purpose: "La situazione del porto a colpo d'occhio, ogni mattina.",
    steps: [
      {
        title: "Cosa guardare",
        items: [
          "In alto: posti occupati, movimenti attesi oggi e importi scaduti da incassare. Tocca un riquadro per aprire il dettaglio.",
          "«Da tenere d'occhio»: addebiti scaduti, contratti in bozza da attivare, contratti in scadenza, assicurazioni scadute, clienti senza informativa firmata, segnalazioni aperte, numeri di contratto rimasti liberi.",
          "«Banchina oggi», «Prossimi incassi» e «Occupazione per darsena» completano il quadro.",
        ],
      },
      {
        title: "Allerte meteo e mare",
        items: [
          "«Allerte meteo e mare»: dai bollettini ufficiali della Protezione Civile, burrasca, tempesta e mare agitato vicino al porto (oggi, domani, dopodomani) e la criticità idrogeologica e temporali della zona.",
          "Con burrasca, tempesta o mare agitato vicino al porto, o allerta arancione o rossa, compare la striscia rossa con «Avvisa i clienti»: apre il messaggio urgente già scritto. Controllalo e premi «Invia».",
          "Dopo l'invio il pulsante diventa «Manda un altro avviso» per 24 ore. Se la direzione ha scelto l'invio automatico, l'avviso parte da solo. Più dettagli nella voce «Allerte».",
        ],
      },
    ],
    tips: ["Quando una voce di «Da tenere d'occhio» è risolta, sparisce da sola."],
    link: { href: "/", label: "Apri il cruscotto" },
  },
  {
    id: "banchina",
    title: "Banchina",
    icon: "dock",
    roles: ALL,
    purpose: "La pagina per il telefono dell'operatore di banchina: arrivi, uscite, partenze e segnalazioni del giorno.",
    steps: [
      {
        title: "Cerca un posto o una barca",
        items: [
          "In cima c'è «Cerca posto o barca»: scrivi il codice del posto (per esempio «C7»), il nome o la matricola della barca o il nome del proprietario. Compaiono subito la barca, il telefono e i pulsanti per arrivo, uscita e partenza; un posto senza barca dice se oggi è libero. Si trovano anche le barche con un contratto che comincia più avanti («Arriva il …»); le vecchie barche e quelle senza posto non compaiono. Tocca il nome della barca per aprire la sua scheda: foto, proprietario, assicurazione e movimenti.",
          "Sotto, le allerte stanno in una riga: «Nessuna allerta meteo o mare per il porto», oppure il riquadro rosso con l'avviso. «Apri le allerte» porta ai bollettini.",
        ],
      },
      {
        title: "Arrivi e partenze",
        items: [
          "Quando arriva una barca attesa, tocca «Registra arrivo».",
          "Se esce per una giornata in mare, tocca «Uscita in mare»; al ritorno «Registra rientro». Il posto resta suo.",
          "L'ultimo giorno del contratto tocca «Registra partenza»: chiede conferma, poi il contratto si chiude e il posto torna libero. Sotto ogni pulsante una riga dice cosa succede («poi torna al suo posto», «lascia il posto, contratto chiuso»).",
          "Se la barca va via per sempre prima della scadenza usa «Partenza anticipata» (chiede conferma).",
          "Toccato il pulsante sbagliato? In cima alla pagina «Appena registrati» mostra i movimenti degli ultimi 15 minuti con «Annulla»: la barca torna com'era (una partenza riapre il contratto, se nel frattempo il posto non è stato dato ad altri). Si annulla solo l'ultimo movimento di ogni barca; dopo 15 minuti serve l'ufficio.",
        ],
      },
      {
        title: "Segnalazioni",
        items: [
          "«Nuova segnalazione», in alto nella pagina (o «Segnala un problema» sotto un risultato della ricerca, già sul posto giusto): scegli posto barca e barca (si compilano a vicenda; l'operatore di banchina sceglie solo tra le barche in porto, l'ufficio tra tutte), tipo (manutenzione, servizio richiesto…) e priorità, scrivi cosa succede e, se serve, «Aggiungi una foto» scattandola col telefono. Nell'elenco la foto si apre toccandola.",
          "«A chi»: «Tutti», un gruppo («Operatori di banchina», «Ufficio», «Direzione») o una persona. Direzione e ufficio partono da «Lavoro da fare» per gli operatori di banchina: così si assegnano i lavori.",
          "Nell'elenco vedi di base le segnalazioni «Per me»: quelle per tutti, per il tuo ruolo, per te o scritte da te; «Tutte» mostra anche le altre. Accanto a ognuna, «Per: …» dice a chi è indirizzata.",
          "Notifiche sul telefono: in fondo al riquadro «Segnalazioni aperte» tocca «Attiva le notifiche». Ti avvisiamo quando arriva una segnalazione indirizzata a te (o al tuo ruolo) e per tutte le urgenti; chi l'ha scritta riceve un avviso quando un altro la chiude. Su iPhone l'app va prima aggiunta alla schermata Home.",
          "Quando è risolta, «Chiudi segnalazione», con una nota facoltativa su com'è andata.",
        ],
      },
      {
        title: "Giro di controllo",
        items: [
          "«Giro di controllo» in alto: «Inizia il giro» elenca tutti i posti in servizio, con la barca che c'è. Per ognuno tocca «A posto» oppure «Problema»: scrivi cosa non va, aggiungi una foto se serve, e nasce una segnalazione sul posto.",
          "In alto vedi quanti posti hai controllato; puoi mostrare solo una banchina o un pontile e «Solo da controllare». Il giro resta aperto anche se chiudi l'app (il pulsante diventa «Continua il giro»), e un collega può continuarlo. Dopo 12 ore senza «Termina il giro» si chiude da solo: il giorno dopo si comincia da capo.",
          "Alla fine «Termina il giro»: il riepilogo dice quanti posti erano a posto, quanti problemi e quanti non controllati. Sotto, gli ultimi giri fatti.",
        ],
      },
      {
        title: "Barche in porto",
        items: ["L'elenco «In porto» è aperto. Sopra ci sono le darsene: toccane una per vedere solo le sue barche; sotto compaiono allora i suoi pontili e le sue banchine, per restringere ancora. «Tutti» torna a tutto il porto, «Tutta la darsena» a tutta la darsena scelta."],
      },
    ],
    tips: [
      "Ufficio e direzione vedono accanto alle barche «Da incassare» con l'importo; l'operatore di banchina non vede le pendenze economiche.",
      "Sul telefono puoi aggiungere l'app alla schermata Home dal menu del browser («Aggiungi a schermata Home»): si apre come un'app.",
    ],
    link: { href: "/banchina", label: "Apri la banchina" },
  },
  {
    id: "mappa",
    title: "Mappa dei posti barca",
    icon: "map",
    roles: ALL,
    purpose: "Ogni posto con il suo stato: libero, occupato, barca fuori, in arrivo, in partenza, oltre scadenza, non disponibile.",
    steps: [
      {
        title: "Come si usa",
        items: [
          "Per l'operatore di banchina la mappa si apre subito sui posti; il giorno da vedere sta in alto, vista (schema o foto) e legenda sotto la mappa. Le pendenze economiche dei clienti non compaiono.",
          "Tocca un posto per vedere barca, proprietario, telefono, contratto e prossime assegnazioni: sul computer il riquadro si apre sopra la mappa, a destra (si chiude con la X); sul telefono sotto la mappa.",
          "Nel riquadro del posto: «Scrivi al proprietario» apre un messaggio già indirizzato a lui (l'operatore di banchina lo vede solo se la barca è in porto); «Segnala» apre una nuova segnalazione già sul posto e sulla barca. Finito, si torna alla mappa.",
          "Per l'ufficio il riquadro si apre con la foto della barca (o la sagoma del suo tipo, se la foto manca), il proprietario con il pulsante verde per chiamarlo e il contratto con una barra che mostra quanto manca alla partenza. Per la banchina in alto c'è una fascia colorata con lo stato del posto, poi righe grandi da toccare col telefono e i pulsanti di arrivo e partenza.",
          "«Aggiungi foto», sull'immagine o sotto il nome della barca, carica la foto o la scatta col telefono: resta nella scheda della barca e si vede ogni volta che si apre il posto.",
          "Cambia la data in alto per vedere il porto in un altro giorno (per esempio a ferragosto).",
          "In alto scegli come vedere i posti: «Mappa» (il porto com'è, con «Schema» o «Foto dal vero»), «Pontili» (per ogni banchina o pontile della darsena una barra dritta con le barche sopra e sotto, disegnate alla loro misura e con la prua verso il pontile) o «Riquadri» (un riquadro grande per posto con codice, disegno della barca e nome). Con «Pontili» e «Riquadri» sotto scegli la darsena. La vista scelta resta per la prossima volta, su quel telefono o computer.",
          "Se è stata caricata la pianta dal vero, «Schema» disegna il porto com'è davvero: pontili e banchine in grigio e su ogni posto la barca che lo occupa, lunga e larga quanto la barca vera, con la prua verso il pontile: barche lunghe e corte toccano tutte il pontile con la prua. Ogni barca è disegnata vista dall'alto secondo il suo tipo (vela con l'albero, motore, gommone con i tubolari, catamarano con i due scafi) e la sua lunghezza (piccola fino a 7 m, media fino a 13 m, grande oltre): lo scafo è chiaro, con il contorno e i dettagli nel colore dello stato (blu occupato, arancio in partenza, rosso in ritardo). I posti liberi sono verdi e vuoti; le barche tratteggiate sono attese o fuori in mare. Il codice del posto è scritto lungo il posto; il nome del pontile compare nel riquadro del posto quando lo tocchi.",
          "Lo schema mostra anche terra, edifici, aree verdi e i servizi del porto (bar, ristorante, parcheggio, cantiere, officina, carburante, Capitaneria, defibrillatore…) con le loro icone; sotto la mappa c'è l'elenco dei servizi. Si preparano in «Impostazioni» → «Mappa del porto» → «Sfondo e servizi della mappa».",
          "«Foto dal vero» mostra le stesse barche e i servizi sopra la foto aerea.",
          "Una banchina vera è spesso più corta della somma delle larghezze massime dei suoi posti (10 posti da 2,5 m non fanno sempre 25 m). Sulla mappa i posti si adattano: quelli con una barca in contratto (anche se è fuori in mare) prendono la larghezza della barca più 10 cm per i parabordi, quelli liberi si dividono lo spazio che resta, al massimo fino alla loro larghezza massima. La larghezza massima del posto, che conta per tariffe e categorie, non cambia. Se le barche assegnate non ci stanno, i posti di quella banchina hanno il bordo rosso e sopra la mappa compare un avviso.",
          "I posti auto riservati (se messi sulla mappa in Impostazioni → Posti auto) compaiono come rettangoli grigi con il loro codice: vuoti se liberi nel giorno mostrato, con un'auto scura vista dall'alto se assegnati (al passaggio dicono a chi); bordo continuo = coperto, tratteggiato = scoperto. Sotto la mappa il conteggio dei liberi e degli assegnati.",
          "Trascina con il mouse per spostarti (sul telefono con due dita); ingrandisci tenendo premuto Ctrl (⌘ sul Mac) mentre giri la rotellina, allargando due dita o con un doppio clic. La rotellina da sola, e sul telefono un dito solo, fanno scorrere la pagina, così passando sopra la mappa non la sposti né la ingrandisci per sbaglio. Sul telefono la mappa si apre già inquadrata sui posti barca; per vedere tutto il porto allontanala con due dita. Quando sei ingrandito, il pulsante in basso a destra torna alla vista intera.",
          "Su un posto libero l'ufficio trova «Assegna il posto»: apre un contratto nuovo già con posto e data.",
        ],
      },
    ],
    tips: ["Un posto in manutenzione o fuori servizio si imposta da «Impostazioni» → «Darsene e posti», toccando il posto: i suoi dati compaiono a destra."],
    link: { href: "/mappa", label: "Apri la mappa" },
  },
  {
    id: "clienti",
    title: "Clienti",
    icon: "owners",
    roles: OFFICE,
    purpose: "L'anagrafica dei proprietari: dati, barche, contratti, estratto conto e privacy.",
    steps: [
      {
        title: "Inserire i clienti",
        items: [
          "Uno alla volta: «Nuovo cliente», persona fisica o azienda.",
          "Tutti insieme da un file Excel: «Importa da Excel». Vedi l'anteprima prima di salvare: doppioni uniti, clienti già presenti (si completano solo i campi vuoti), righe da correggere o escludere. Un'importazione si può annullare.",
        ],
      },
      {
        title: "Nella scheda del cliente",
        items: [
          "«Aggiungi barca» e «Nuovo contratto» partono già con il cliente scelto.",
          "Privacy: stampa l'informativa, falla firmare e registra i consensi nella scheda.",
          "«Estratto conto»: addebiti e incassi del cliente.",
          "Chi non ha più un contratto attivo si può spostare nella categoria «Ex cliente»: esce dall'elenco normale ma resta consultabile nella sua linguetta. Se torna con un nuovo contratto, esce da solo dalla categoria.",
        ],
      },
      {
        title: "Accesso all'app per il diportista",
        items: [
          "Nella scheda del cliente, riquadro «Accesso all'app» → «Invita una persona»: il titolare, un familiare o lo skipper. Serve il codice fiscale o la partita IVA nella scheda: è la prova che chiediamo a chi attiva.",
          "Nasce un codice di 8 caratteri, valido 30 giorni e una volta sola. Consegnalo con il «Foglio di benvenuto» (da stampare, con il QR code), con «Copia messaggio» o con «WhatsApp».",
          "La persona apre il collegamento o inquadra il QR, scrive il codice fiscale dell'intestatario (per le società la partita IVA), sceglie email e password e conferma l'email. Da lì entra dalla normale pagina di accesso e vede solo l'area del suo cliente, mai il gestionale.",
          "Nello stesso riquadro vedi chi ha l'accesso e quando è entrato l'ultima volta. «Revoca» lo toglie subito; «Nuovo codice» sostituisce un codice perso, scaduto o bloccato dopo troppi tentativi sbagliati.",
          "Al primo accesso il diportista legge l'informativa privacy del porto (quella di «Impostazioni» → «Porto») con la parte sull'uso dell'app e la accetta: la presa visione si registra da sola nella scheda del cliente, in forma digitale. Il passo dopo è «Attiva le notifiche»: con un tocco il telefono chiede il permesso; si può anche scegliere «Non ora» e attivarle più tardi da «Messaggi». Se cambi il testo dell'informativa, al prossimo accesso gliela richiediamo.",
          "Nell'app il diportista vede la foto della sua barca, se l'avete caricata (altrimenti la sagoma del tipo di barca); non può cambiarla.",
        ],
      },
    ],
    tips: [
      "Su richiesta del cliente: «Esportazione completa dei dati» oppure «Anonimizza i dati personali» (contratti e contabilità restano, ma non più riconducibili a lui).",
      "Il nome della categoria «Ex cliente» si cambia in «Impostazioni» → «Porto».",
    ],
    link: { href: "/clienti", label: "Apri i clienti" },
  },
  {
    id: "barche",
    title: "Barche",
    icon: "boats",
    roles: OFFICE,
    purpose: "Le unità da diporto, con misure, proprietario, assicurazione e posto assegnato.",
    steps: [
      {
        title: "Come si usa",
        items: [
          "Ogni barca appartiene a un cliente: si aggiunge dalla scheda del cliente («Aggiungi barca») o da «Barche» → «Nuova barca».",
          "Lunghezza fuori tutto e larghezza massima sono obbligatorie: servono a proporre solo i posti in cui la barca entra.",
          "Inserisci compagnia, polizza e scadenza dell'assicurazione: le scadenze compaiono nel cruscotto.",
          "La scheda della barca mostra contratto, posto e ultimi movimenti in banchina.",
          "In alto a destra c'è la foto della barca: «Aggiungi foto» la carica dal computer o la scatta col telefono, «Cambia foto» la sostituisce e «Togli la foto» la elimina. Senza foto si vede una sagoma del tipo di barca (vela, motore, gommone, catamarano). Le foto non si cercano in rete: si usano solo quelle caricate da voi.",
        ],
      },
    ],
    tips: ["Le misure si scrivono in metri, con la virgola (es. 9,50).", "L'operatore di banchina non ha la voce «Barche»: con «Cerca posto o barca» nella pagina Banchina trova solo le barche con il posto o in arrivo e ne apre la scheda, senza modificarla."],
    link: { href: "/barche", label: "Apri le barche" },
  },
  {
    id: "contratti",
    title: "Contratti",
    icon: "contracts",
    roles: OFFICE,
    purpose: "Assegnare un posto a una barca per un periodo, con importo, rate e stampa del contratto.",
    steps: [
      {
        title: "Creare un contratto",
        items: [
          "«Nuovo contratto»: scegli cliente, barca, tipo (annuale, stagionale, mensile, transito) e date.",
          "Gli annuali vanno per anno solare e finiscono sempre il 31 dicembre; gli stagionali vanno dal 1° maggio al 30 settembre. I pulsanti «Anno …» e «Stagione …» compilano le date da soli, anche per l'anno successivo.",
          "L'app propone solo i posti liberi in cui la barca entra e calcola l'importo dal listino. L'importo resta modificabile.",
          "«Scegli dalla mappa» apre lo schema del porto: i posti liberi e adatti alla barca sono verdi, tocca quello che vuoi.",
          "Salvato, il contratto è una bozza: non ha numero e in stampa porta la scritta «BOZZA». Si modifica con «Modifica».",
          "In «Altri spazi e spese» aggiungi spazio a terra, posti auto, carrello, spese fisse e i servizi o le cauzioni del listino. Servizi e cauzioni del listino in vigore alla data di inizio compaiono subito come pulsanti (non serve scegliere prima la barca): toccane uno per aggiungerlo, con il suo prezzo, che puoi cambiare; quelli già aggiunti hanno la spunta. Se nessun listino copre la data di inizio, l'app lo dice. Accanto alle date, la casella «Annuale» copre fino al 31 dicembre.",
          "Posto auto: spuntando «Posto auto coperto» o «Posto auto scoperto» compare «Quale posto auto», con i posti del tipo giusto creati in Impostazioni → Posti auto. Si sceglie dall'elenco o con «Scegli dalla mappa»; quelli già assegnati a un altro contratto in quelle date (o fuori servizio) sono grigi e dicono di chi sono. Il codice del posto auto va nel contratto, che lo stampa. Lo stesso vale nella scheda del contratto, in «Aggiungi spazio o spesa». Se il porto non ha posti auto di quel tipo resta il numero scritto a mano. Un contratto in bozza non impegna il posto auto: all'attivazione l'app controlla che sia ancora libero.",
        ],
      },
      {
        title: "Attivare e stampare",
        items: [
          "«Attiva il contratto»: scegli il numero di rate, la scadenza della prima e la cadenza. Il contratto prende il numero e nascono gli addebiti nello scadenziario.",
          "Se il contratto attivato è già cominciato (inizia oggi o prima), si apre una finestra con la domanda «La barca è già arrivata in porto?»: «Sì» registra subito l'arrivo, così non serve farlo dopo dalla banchina; se il contratto è iniziato prima di oggi scegli il giorno dell'arrivo (quello di inizio del contratto o un altro). «No, non è ancora arrivata» (o Esc) chiude la finestra e la barca resta in arrivo.",
          "«Stampa» apre il contratto pronto da firmare; per avere il file scegli «Salva come PDF» nella finestra di stampa. Finché non è firmato, in alto c'è l'avviso giallo con il giorno della firma (oggi di partenza): sceglilo e premi «Segna come firmato». Poi la data compare in «Firmato il» nel riepilogo, con la matita per correggerla.",
          "Le note del contratto stanno in fondo al riepilogo: «Aggiungi una nota» apre il campo solo quando serve.",
          "In cima al contratto stampato il riquadro «In sintesi» riassume posto, barca, periodo, scadenza dell'assicurazione, importi e rate: i dati arrivano dalle schede, quindi se lì manca qualcosa compare «—».",
        ],
      },
      {
        title: "Correggere o chiudere",
        items: [
          "Cambiare un contratto attivo: «Modifica» in alto nella scheda. Salvando, il contratto prende un numero nuovo che sostituisce il precedente (il vecchio numero non viene più usato e la stampa scrive «sostituisce il n. …»): ristampalo con «Ristampa il contratto» e fallo firmare di nuovo. Le rate già incassate restano; quelle non incassate si dividono il nuovo importo alle stesse scadenze. Se era tutto incassato e l'importo sale nasce un addebito per la differenza; se scende sotto il già incassato l'avviso dice quanto rimborsare in contabilità.",
          "«Altre azioni», in alto accanto a «Modifica» e «Stampa», raccoglie «Torna in bozza», «Annulla il contratto» e, per le bozze, «Elimina la bozza».",
          "In alternativa, finché la barca non è arrivata: «Torna in bozza», correggi e riattiva. Il numero liberato viene segnalato e lo riprende il primo contratto attivato.",
          "«Annulla il contratto» (finché la barca non è arrivata): il posto torna libero e gli addebiti non incassati vengono annullati. Un contratto attivato non si elimina, perché il numero e i conti devono restare; con la barca in porto si chiude registrando la partenza, anche in anticipo.",
          "«Elimina la bozza» cancella del tutto una bozza che non ha mai avuto addebiti; quelle che ne hanno avuti (tornate in bozza dopo l'attivazione) si annullano.",
          "Il contratto si chiude quando in banchina si registra la partenza della barca.",
        ],
      },
    ],
    tips: ["I numeri dei contratti sono progressivi per anno e senza buchi: per questo le bozze non hanno numero."],
    link: { href: "/contratti", label: "Apri i contratti" },
  },
  {
    id: "messaggi",
    title: "Messaggi",
    icon: "messages",
    roles: ALL,
    purpose: "Avvisi ai diportisti: arrivano nella loro area dell'app e come notifica sul telefono, se l'hanno attivata.",
    steps: [
      {
        title: "Scrivere",
        items: [
          "«Nuovo messaggio» → scegli a chi: tutti i clienti con contratto attivo, una darsena, un tipo di contratto (annuali, stagionali…), chi è in porto adesso, oppure un singolo cliente.",
          "L'operatore di banchina vede e scrive solo ai clienti con la barca in porto adesso: chi è in porto in una darsena, chi è in porto o un cliente in porto; anche nei messaggi dell'ufficio vede solo loro tra i destinatari. Direzione e ufficio scrivono a tutti e vedono tutti.",
          "Tipo: «Informazione», «Lavori o disservizio» oppure «Urgente» (meteo, sicurezza). Gli urgenti restano in evidenza nell'app del cliente finché non li apre.",
          "Dalla scheda del cliente, riquadro «Accesso all'app» → «Scrivi un messaggio», il destinatario è già scelto.",
          "«Aggiungi una foto» (facoltativa): dal telefono la scatti o la scegli dalla galleria, dal computer scegli un'immagine. Il cliente la vede sotto il testo del messaggio.",
        ],
      },
      {
        title: "Chi l'ha letto",
        items: [
          "Aprendo un messaggio vedi, cliente per cliente, chi l'ha letto e quando. Per gli urgenti non letti c'è il pulsante «Chiama».",
          "I clienti senza app attiva non ricevono niente subito: vedranno il messaggio quando attiveranno l'accesso.",
        ],
      },
    ],
    tips: ["Un messaggio inviato non si modifica: per una correzione mandane un altro allo stesso gruppo."],
    link: { href: "/messaggi", label: "Apri i messaggi" },
  },
  {
    id: "meteo",
    title: "Allerte",
    icon: "weather",
    roles: ALL,
    purpose: "Burrasca, mare agitato e criticità della zona dai bollettini della Protezione Civile, e l'avviso ai diportisti.",
    steps: [
      {
        title: "Cosa si vede",
        items: [
          "«Vento e mare»: dal bollettino di vigilanza meteorologica, per oggi, domani e dopodomani, i fenomeni previsti vicino al porto (entro 70 km): venti forti, burrasca, tempesta, raffiche frequenti, mare molto mosso, agitato o grosso, moto ondoso in aumento. In rosso quelli per cui avvisare. Sotto ogni giorno c'è il testo nazionale su venti e mari.",
          "«Criticità idrogeologica e temporali»: dal bollettino di criticità, l'allerta (verde, gialla, arancione, rossa) per la zona di allerta del porto, oggi e domani.",
          "Lo stesso riquadro, più piccolo, è nel «Cruscotto» e nella «Banchina». I bollettini escono ogni giorno nel primo pomeriggio: la mattina si vede quello del giorno prima.",
          "Servono la posizione e il Comune del porto, in «Impostazioni» → «Porto».",
        ],
      },
      {
        title: "Mandare l'avviso",
        items: [
          "La striscia rossa compare con burrasca, tempesta o mare agitato vicino al porto, oppure con allerta arancione o rossa. Il pulsante apre il messaggio urgente già scritto: controllalo, cambia se vuoi i destinatari, e premi «Invia».",
          "Direzione e ufficio avvisano tutti i clienti con contratto attivo; l'operatore di banchina chi è in porto adesso, oppure una darsena.",
          "Dopo l'invio il pulsante diventa «Manda un altro avviso» per 24 ore, così si vede che l'avviso è già partito.",
        ],
      },
    ],
    tips: [
      "Per la navigazione fanno fede anche gli avvisi di burrasca e il meteomar dell'Aeronautica Militare e gli avvisi della Capitaneria; per le allerte, quella della Regione.",
      "Zona di allerta e invio automatico li sceglie la direzione in «Impostazioni» → «Porto».",
    ],
    link: { href: "/meteo", label: "Apri le allerte" },
  },
  {
    id: "contabilita",
    title: "Contabilità",
    icon: "accounting",
    roles: OFFICE,
    purpose: "Quanto devono i clienti, quanto è stato incassato e le entrate e uscite di cassa e banca. Non sostituisce la fatturazione elettronica.",
    steps: [
      {
        title: "Scadenziario e incassi",
        items: [
          "Le rate dei contratti compaiono da sole. Per altri importi (servizi, utenze…) usa «Nuovo addebito».",
          "Apri un addebito e premi «Registra incasso»: data, importo (anche parziale) e metodo di pagamento.",
          "Ogni incasso finisce da solo in prima nota: i contanti in cassa, tutto il resto in banca.",
          "Incasso sbagliato? «Storna» lo toglie anche dalla prima nota.",
        ],
      },
      {
        title: "Prima nota e riepilogo",
        items: [
          "«Prima nota»: entrate e uscite di cassa e banca mese per mese. «Registra movimento» per spese e altre entrate che non sono addebiti.",
          "Se tenevate la prima nota in Excel, importala con «Importa da Excel», con anteprima e annullamento.",
          "«Riepilogo»: l'anno mese per mese, con i crediti ancora da incassare.",
          "«Esporta CSV» salva scadenziario o prima nota in un file per il commercialista, che si apre con Excel.",
        ],
      },
    ],
    link: { href: "/contabilita", label: "Apri la contabilità" },
  },
  {
    id: "tariffe",
    title: "Tariffe",
    icon: "tariffs",
    roles: OFFICE,
    purpose: "I listini dei prezzi: servono a proporre l'importo dei contratti, che resta sempre modificabile.",
    steps: [
      {
        title: "Come si usa",
        items: [
          "Un listino ha un periodo di validità e i prezzi per ogni categoria di posto e tipo di contratto (annuale, stagionale, mensile, transito).",
          "In «Dati del listino» scegli l'aliquota e se i prezzi che scrivi sono «Senza IVA» (l'IVA si aggiunge) o «IVA inclusa». I contratti propongono sempre gli importi IVA compresa.",
          "Per ogni categoria: rifiuti e condominio, proposti come voci dei contratti annuali. Le colonne «IVA» e «Totale annuo» (annuale + rifiuti + condominio + IVA) si calcolano da sole.",
          "«Stagioni»: indica i periodi di media e alta stagione; i giorni che restano sono bassa stagione e compaiono nell'elenco da soli.",
          "Sopra la griglia c'è una scheda per la «Tariffa base» e una per ogni darsena. Le darsene con lo stesso nome hanno una scheda sola e gli stessi prezzi.",
          "Nella scheda «Tariffa base» spunta le darsene a cui si applica (una, alcune o «Tutte»; nessuna = spenta). Le altre usano i prezzi della loro scheda.",
          "Nella scheda di una darsena: «Usa i prezzi di …» o «Torna alla tariffa base», e «Copia i prezzi da» per riprendere la tariffa base o quella di un'altra darsena. Le caselle lasciate vuote usano la tariffa base. Sotto, «Prezzi di:» sceglie tutta la darsena oppure una sua banchina o un suo pontile: lì si scrivono i prezzi propri di quella struttura (le caselle vuote usano quelli della darsena); «Togli i prezzi propri» la riporta ai prezzi della darsena.",
          "«Servizi e cauzioni»: le voci a prezzo fisso da aggiungere ai contratti; le cauzioni senza IVA. Nel contratto compare il nome che scrivi; se il nome parla di posto auto, carrello o spazio a terra, il contratto chiede anche numero e periodo.",
          "«Simulatore»: prova quanto costa un posto per una barca e un periodo.",
        ],
      },
    ],
    tips: ["L'ufficio consulta le tariffe; le modifica solo la direzione."],
    link: { href: "/tariffe", label: "Apri le tariffe" },
  },
  {
    id: "impostazioni",
    title: "Impostazioni",
    icon: "settings",
    roles: ADMIN,
    purpose: "Dati del porto, darsene con banchine e pontili, categorie, persone che lavorano in porto e registro delle operazioni.",
    steps: [
      {
        title: "Le linguette",
        items: [
          "«Porto»: dati della società, logo della società di gestione (compare nel menu e nelle stampe), spese di gestione e quota rifiuti, nome della categoria «Ex cliente», testo dell'informativa privacy.",
          "«Contratto»: tutto il contratto stampato, dal titolo alle firme, si scrive come serve al porto in un unico testo. I dati di ogni contratto entrano dai campi tra graffe (scegli il campo nella colonna a lato e si inserisce dove sta il cursore): per esempio {conduttore} (tutti i dati del cliente), {unita} (tutti i dati della barca), {posto}, {inizio}, {fine}, {canone}, {totale}; da soli su una riga {sintesi} (riquadro «In sintesi»), {elenco_spazi}, {tabella_canone} e {firme}. A inizio riga «# » fa il titolo, «## » una riga al centro in grassetto, «4)» un articolo con il numero in grassetto, «- » una voce di elenco; **testo** va in grassetto. Dati e importi si stampano in grassetto da soli. Sotto c'è l'anteprima sull'ultimo contratto; «Ripristina il modello» rimette il contratto originale. Le modifiche valgono alla prossima stampa di ogni contratto, anche di quelli già fatti.",
          "«Porto» → «Area diportisti e allerte»: orari dell'ufficio e informazioni utili che i diportisti vedono nell'app, posizione del porto (da Google Maps) per capire se burrasca e mare agitato lo riguardano, zona di allerta della Protezione Civile (trovata dal Comune, oppure scelta a mano) e, se volete, l'invio automatico dell'avviso.",
          "«Darsene e posti»: in alto le darsene, affiancate, ognuna con la barra di oggi (occupati, liberi, non disponibili), e sopra il totale del porto; toccandone una si apre la sua scheda (sul computer sotto, a tutta larghezza; sul telefono a tutta pagina, con «Darsene» per tornare). La scheda ha due linguette: «Posti» (i posti colorati come sulla mappa, divisi per banchina e pontile) e «Darsena» (nome, sigla, prezzi, disposizione, unione ed eliminazione). Sotto la scheda c'è il riquadro «Sulla mappa». «Trova un posto» in alto apre la darsena e sceglie il posto cercato. Se manca qualcosa per partire, in cima compaiono i «Primi passi del porto».",
          "In «Posti» ogni banchina e ogni pontile della darsena ha il suo riquadro, con il tipo («Banchina» o «Pontile») e il nome: i posti sono disegnati come in porto, sopra un lato e sotto l'altro; se sono più lunghi dello schermo vanno a capo. Nel menu del riquadro: «Nome e tipo», «Disposizione dei posti», «Aggiungi posti qui» e «Rendi darsena a sé» (il riquadro che si apre si chiude con la X in alto a destra). «+ Banchina o pontile» ne crea uno nuovo, vuoto. Se la darsena ha posti non ancora divisi (per esempio dopo l'aggiornamento dell'app, quando c'erano i moduli), in cima compare «Dividi in banchine e pontili»: ogni parte staccata sulla mappa diventa una banchina o un pontile (il tipo si corregge con «Nome e tipo»); si annulla con «Indietro».",
          "«Sulla mappa», sotto la scheda della darsena, si apre con «Mostra sulla mappa» (o con «Sulla mappa» accanto a una banchina o a un pontile, che inquadra solo quello) e si chiude con «Chiudi la mappa»: la pagina resta la stessa. Ha gli stessi comandi di «Mappa del porto»: sposti, ruoti, allinei e disponi i posti, poi «Salva la pianta». Con modifiche non salvate, chiudendo la mappa, passando a «Darsena», andando in un'altra pagina o chiudendo il browser l'app chiede conferma: annullando si resta e le modifiche si possono ancora salvare (vale anche in «Mappa del porto» e in «Posti auto»). I posti scelti nella scheda sono gialli sulla mappa; i posti che tocchi sulla mappa diventano subito i posti scelti della scheda, da modificare a destra. Se tocchi un posto di un'altra darsena, la scheda passa a quella darsena.",
          "Per modificare i posti basta toccarli: a destra (sul telefono sotto i posti, con il pulsante «Modifica» nella barra in basso) compaiono i dati del posto toccato da cambiare subito (codice, stato, categoria, misure, lato, acqua, corrente, note), con chi lo occupa oggi e il collegamento al contratto o a «Nuovo contratto su questo posto». Toccando altri posti si modificano tutti insieme: i campi mostrano già i valori che i posti hanno in comune (per esempio la categoria); dove sono diversi restano su «Non cambiare» o vuoti e ogni posto resta com'è. «Scegli» in alto sceglie tutti, un lato, una banchina o un pontile, o una categoria; con Maiuscole premuto si scelgono tutti i posti tra due; col mouse si può anche tenere premuto il tasto e passare sopra i posti per sceglierli (o toglierli, se il primo era già scelto); la X toglie la scelta. Tasto destro su un posto (sul telefono: dito tenuto premuto) apre il menu delle azioni sul posto o sui posti scelti. I posti scelti sulla mappa sono anche quelli della scheda: se ne togli uno nella scheda, si toglie anche sulla mappa. Sotto, «Altre azioni»: «Cambia i codici…», «Inverti la numerazione…» («Parti dall'altra estremità»: il primo posto va dove c'era l'ultimo; «Scambia i lati»: sinistra e destra si scambiano; ogni posto tiene codice, misure e contratti), «Gira la prua delle barche…» (con la mappa del porto: le barche delle banchine o dei pontili dei posti scelti si girano sulla mappa, con la prua dall'altra parte; numeri, lati e posizioni restano uguali, e premendo di nuovo torna com'era; c'è anche nel menu di ogni banchina o pontile), «Vedi sulla mappa», «Sposta in un'altra banchina o pontile…», «Fanne una banchina o un pontile nuovo…» ed «Elimina…».",
          "Dettagli delle azioni sui posti scelti: la modifica di più posti cambia categoria (scegliendola, lunghezza e larghezza prendono le sue misure, che puoi correggere prima di applicare), stato, misure, fondale, acqua e corrente. Quando cambiano lunghezza o larghezza (di un posto o di più posti insieme) la mappa si aggiorna da sola: il posto resta attaccato al pontile o alla banchina e cambia verso l'acqua (di prua conta la lunghezza, all'inglese la larghezza). «Sposta in un'altra banchina o pontile…» mette i posti scelti in una struttura della stessa darsena; quelle rimaste vuote spariscono. «Elimina…» toglie i posti: quelli con contratti restano e vanno messi fuori servizio.",
          "Per cambiare la sigla a tutti i posti di una darsena: in «Posti» → «Scegli: Tutti» → «Cambia i codici…», scrivi la nuova sigla e scegli «Mantieni i numeri» (CN7 → G7) oppure «Rinumera in fila» (in ordine di codice dal primo numero in poi, serve quando sigle diverse hanno gli stessi numeri, come CN1 e CS1). Contratti e pianta restano collegati ai posti. La sigla della darsena si cambia nella linguetta «Darsena».",
          "Il codice di un posto con un contratto attivo (in corso o che deve ancora iniziare) non si può cambiare: il contratto riporta il codice del posto e i contratti attivi non si modificano. Nel pannello del posto il codice è bloccato e dice quale contratto lo tiene; in «Codici» compare l'avviso e nessun codice cambia finché quei posti sono tra i scelti. Per dare un nuovo codice: chiudi o annulla il contratto, cambia il codice e fai un nuovo contratto per quel posto.",
          "L'ordine delle darsene (mappa, elenchi, tariffe) si cambia trascinando la maniglia ⠿ delle schede in alto, oppure con «Ordine» nella linguetta «Darsena». Lì ci sono anche i prezzi («Apri in Tariffe»), «Disposizione dei posti», «Unisci a» un'altra darsena ed «Elimina la darsena…» (per confermare si riscrive il nome). «+ Aggiungi posti» in «Posti» apre il modulo con l'anteprima dei codici che verranno creati: in rosso quelli che esistono già e verranno saltati.",
          "Se dai a una darsena il nome di una che esiste già, l'app lo segnala e chiede che cosa fare: unirle (i posti passano alla darsena scelta con codici, misure e contratti) o tenerle separate. Anche le darsene con lo stesso nome create in momenti diversi (per esempio dal riconoscimento automatico) compaiono in un avviso con «Unisci in …». Le banchine e i pontili di ognuna restano tali e sulla pianta si spostano e si tracciano da soli (vedi «Mappa del porto»).",
          "«Mappa del porto» ha in alto un menu con le sue parti: «Posti sulla foto» (l'editor), «Foto aerea», «Riconoscimento automatico», «Sfondo e servizi» e «Base disegnata»; si vede solo quella scelta e passando da una all'altra le modifiche non salvate restano.",
          "«Posti auto»: crea i posti auto riservati in blocco (sigla, dal numero al numero, coperti o scoperti, misure), toccane uno per cambiarne codice, tipo, misure, note o metterlo fuori servizio (o eliminarlo, se non è mai stato in un contratto). In «Sulla mappa» li disponi: «Posa sulla mappa» (un clic per posto), «Metti in fila» (scegli i posti, poi clicca inizio e fine della fila: si mettono uno accanto all'altro in ordine di codice, «Inverti il lato» se finiscono dalla parte sbagliata), «Allinea in fila» (raddrizza i posti scelti dove sono: stessa linea, stesso angolo, uno accanto all'altro senza spazi, in ordine di codice), «Lunghezza −5 m … +5 m» (allunga o accorcia la fila dei posti scelti cambiando lo spazio tra i posti), «Aggiungi un posto» (il posto con il codice successivo, stesso tipo e misure, in fondo alla fila scelta, senza ridisegnarla) e «Togli l'ultimo» (o «Togli P…» con un posto solo scelto: lo elimina, se non è mai stato in un contratto), trascina per spostare (Maiuscole o Ctrl per sceglierne più d'uno), ruota, «Togli dalla mappa»; poi «Salva i posti auto». Sotto c'è la base disegnata (o lo schema) con i posti barca in trasparenza; «Foto dal vero» si sceglie.",
          "«Mappa del porto»: carica la foto aerea, imposta la scala misurando una distanza nota, poi disponi i posti tracciando ogni pontile dalla radice alla testata: la linea serve anche a disegnare il pontile nello schema della mappa. In «Disponi un pontile» scegli l'ormeggio: «Di prua» (barche perpendicolari, con la prua al pontile) o «All'inglese» (barche di fianco al pontile, una dietro l'altra); vale anche per «Nuovo pontile» e «Ridisegna con una linea». Un pontile già disposto cambia subito, senza ritracciarlo: scegli l'ormeggio in «Disponi un pontile» con quel pontile selezionato, oppure tocca un suo posto e usa «Ormeggio» nel riquadro a destra (vale anche per un modulo o per i posti scelti); all'inglese la linea si allunga verso la testata quanto serve perché le barche non si sovrappongano. «Allinea in fila», l'allungamento e i posti aggiunti dopo riconoscono da soli le file all'inglese. «Allinea in fila» mette i posti uno accanto all'altro, senza spazi (per distanziarli c'è «Lunghezza +»); i posti che guardano dalla stessa parte restano una fila sola, anche se uno è molto più lungo. «Lunghezza −» accorcia la fila anche sotto le larghezze massime dei posti, per farla coincidere con la banchina della foto: i posti si disegnano più stretti (fino al 40%), le loro misure non cambiano; «Allinea in fila» li riporta invece alla larghezza piena. «Allinea in fila» lascia le estremità allineate come sono; per metterle in linea, accanto c'è «Allinea: Prua / Centro / Poppa»: ogni posto scivola solo avanti o indietro lungo la sua freccia bianca finché le prue (dove punta la freccia), i centri o le poppe sono sulla stessa linea, senza cambiare angolo né posizione lungo la fila. I posti con la freccia opposta (l'altro lato di un pontile) si allineano per conto loro; se un posto ha la freccia sbagliata, prima giragliela. «Riconoscimento automatico» propone pontili e banchine dalla foto. Su ogni posto (anche su quelli di un nuovo pontile, prima di crearlo) una freccia bianca indica da che parte va la prua della barca: se è dal lato sbagliato, tocca un posto e usa «Gira la prua delle barche» nel riquadro a destra; vale per tutta la banchina o il pontile e cambia solo il verso delle barche sulla mappa, non i numeri né le posizioni (si salva con «Salva la pianta»).",
          "«Nuovo pontile» (in alto, dopo «Disponi un pontile») disegna un pontile che non esiste ancora: clicca sulla foto la radice e la testata, poi a destra scegli sigla, nome, tipo (pontile o banchina), posti a sinistra e a destra e categoria; l'anteprima mostra i posti sulla foto. «Crea il pontile» lo crea con i posti già disposti lungo la linea (numerati dalla radice, prima il lato sinistro) e salva prima le modifiche in corso alla pianta.",
          "Per ritoccare la pianta usa «Seleziona» e scegli cosa spostare: «banchina o pontile» (tutta la struttura del posto toccato), «posti scelti» (tocchi tu i posti da muovere insieme; toccane uno già scelto per toglierlo) o «posto singolo».",
          "Ogni banchina e ogni pontile di una darsena ha sulla pianta la sua linea e si sposta, ruota e traccia da solo. Nello schema della mappa ognuno è disegnato per conto suo.",
          "In «Darsene e posti» ogni banchina o pontile ha il suo menu: «Nome e tipo», «Disposizione dei posti» (in ordine di codice dalla radice, alternati o tutti da un lato; sulla pianta lungo la sua linea), «Aggiungi posti qui» e «Rendi darsena a sé»; accanto al menu, «Sulla mappa» apre la mappa inquadrata su quello. «Scegli» → il suo nome sceglie tutti i suoi posti.",
          "I posti aggiunti da «Darsene e posti» a una banchina o a un pontile già disegnati non vanno disposti a mano: si mettono da soli dopo l'ultimo posto del loro lato, alla stessa distanza e con lo stesso orientamento (su un lato ancora vuoto, di fronte ai posti dell'altro lato). Se serve, ritoccali con «Seleziona».",
          "Per fare una banchina o un pontile nuovo con posti che ci sono già (per esempio un braccio a L): in «Darsene e posti» → «Posti» tocca i posti e sotto usa «Fanne una banchina o un pontile nuovo…» (oppure, nell'editor della mappa, «posti scelti» → «Fanne una banchina o un pontile»): i posti restano nella darsena, con la stessa sigla, categoria e gli stessi numeri, ma diventano una struttura a sé che sulla mappa si sposta da sola.",
          "«Sfondo e servizi della mappa»: «Terra e acqua dai colori della foto» ricava da solo moli, banchine e piazzali (se sbaglia, cambia la sensibilità); «Edifici e servizi con Claude» propone edifici, aree verdi e servizi visibili. Poi ritocca: «Terra» e «Togli terra» aggiungono o tolgono zone con un clic per vertice, «Edificio» e «Verde» disegnano forme, «Servizio» posa un segnaposto scelto dall'elenco (con un nome, se vuoi). Con «Seleziona» sposti vertici e servizi o li elimini. Infine «Salva lo sfondo».",
          "«Base disegnata della mappa»: per uno schema da mappa illustrata carica una base fatta da un grafico ricalcando la foto aerea (terra, moli, pontili, edifici, verde; niente barche, scritte o servizi, che aggiunge l'app). Va in PNG con la stessa inquadratura della foto, anche a risoluzione doppia. Con la base caricata lo schema usa quella e nell'editor restano solo i servizi, che la direzione sposta quando vuole.",
          "«Indietro» e «Avanti», come in Word o Excel, annullano e rifanno le modifiche una alla volta. Negli editor della mappa («Posti sulla foto», «Sfondo e servizi», «Posti auto») valgono per le modifiche non ancora salvate (anche con Ctrl+Z e Ctrl+Y). In «Porto» (in alto) e nella scheda di ogni darsena in «Darsene e posti» annullano anche quelle già salvate: modifica dei posti, codici, numerazione, banchine e pontili creati, divisi o spostati, disposizione, nomi e tipi; tenendo il mouse sul pulsante si legge quale modifica annulla. Se nel frattempo è cambiato altro (per esempio la pianta salvata dalla mappa, o posti aggiunti o eliminati) l'app non annulla, per non rovinare il lavoro fatto dopo. Aggiungere ed eliminare posti non si annulla.",
          "«Categorie»: le classi dei posti per misura.",
          "«Utenti»: aggiungi persone, cambia il ruolo, reimposta la password.",
          "«Registro»: chi ha creato, modificato, esportato o cancellato dati personali e contabili.",
        ],
      },
      {
        title: "I ruoli",
        items: [
          "Direzione: tutto, comprese impostazioni, tariffe e utenti.",
          "Ufficio: clienti, barche, contratti e contabilità.",
          "Operatore di banchina: mappa, arrivi e partenze, segnalazioni; vede solo nome e telefono del proprietario e nessun dato contabile.",
        ],
      },
    ],
    link: { href: "/impostazioni", label: "Apri le impostazioni" },
  },
  {
    id: "account",
    title: "Il mio account",
    icon: "account",
    roles: ALL,
    purpose: "Il tuo nome e la tua password.",
    steps: [
      {
        title: "Come si usa",
        items: [
          "Tocca il tuo nome in fondo al menu (sul telefono: «Altro» → «Il mio account»).",
          "Al primo accesso cambia la password provvisoria con una tua, di almeno 10 caratteri.",
          "Password dimenticata: nella pagina di accesso tocca «Password dimenticata?» e scrivi la tua email. Ti arriva un collegamento per sceglierne una nuova (guarda anche nella posta indesiderata). In alternativa la direzione può darti una password provvisoria da «Impostazioni» → «Utenti».",
        ],
      },
    ],
    tips: ["Chi lavora in più porti trova «Cambia porto» nel menu.", "Tocca l'occhio a destra del campo password per vedere quello che stai scrivendo; toccalo di nuovo per nasconderlo."],
    link: { href: "/account", label: "Apri il mio account" },
  },
  {
    id: "problemi",
    title: "Se qualcosa va storto",
    icon: "help",
    roles: ALL,
    purpose: "Le correzioni più comuni.",
    steps: [
      {
        title: "Casi frequenti",
        items: [
          "Ho registrato un'uscita in mare per sbaglio: registra subito il rientro (e viceversa).",
          "Ho registrato una partenza per sbaglio: la partenza chiude il contratto e non si annulla. Avvisa subito l'ufficio.",
          "Ho registrato un incasso sbagliato: apri l'addebito e premi «Storna», poi registralo di nuovo.",
          "Ho attivato un contratto con un errore: «Modifica» nella scheda del contratto (numero nuovo, da ristampare), oppure «Torna in bozza», correggi e riattiva.",
          "Una pagina mostra dati vecchi: ricarica la pagina.",
          "Non trovo una sezione nel menu: non è prevista per il tuo ruolo. Se ti serve, chiedi alla direzione di cambiarlo.",
          "Sul telefono Samsung l'app è scura o grigia: è Samsung Internet che, con il telefono in tema scuro, scurisce le pagine da solo (il sito non lo può impedire). In Samsung Internet tocca il menu ≡ in basso a destra e spegni «Modalità scura»; oppure menu ≡ → Impostazioni → Laboratori → attiva «Usa il tema scuro dei siti web». Poi chiudi e riapri l'app. All'apertura l'app mostra lo stesso avviso una volta.",
        ],
      },
    ],
  },
];

export function guideFor(role: Role): GuideSection[] {
  return GUIDE.filter((s) => s.roles.includes(role));
}
