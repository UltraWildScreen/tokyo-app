# Tokyo

> quando dimentichi i dadi a casa

PWA per giocare a Tokyo con gli amici senza dadi fisici: dadi 3D realistici sul telefono e tabellone delle vite.

## Funzioni

**Schermata iniziale**
- Sullo sfondo due dadi 3D (dello stesso tipo scelto sotto) vengono lanciati, restano fermi 2 secondi e poi ripartono.
- Giocatori con nome, colore e **penalità** (default 0, con − / +). La penalità riduce le vite di partenza: non può essere negativa né arrivare al totale delle vite (se abbassi le vite, le penalità fuori scala si abbassano da sole).
- **Aggiungi giocatore** per aggiungere righe, **✕** per toglierle (minimo 2).
- Scelta del **dado** (D6, D8, D10, D12, D20 — i due dadi sono sempre dello stesso tipo) e dei **punti vita iniziali** (default 5, sono anche il massimo).

**Partita**
- In alto le vite dei giocatori: fino a 4 giocatori box 2×2, oltre un elenco compatto.
  - Il tabellone è bloccato per evitare tocchi accidentali: **Segna punti** per modificarlo, **Fatto** per bloccarlo.
  - Le vite scendono; chi arriva a 0 è eliminato (grigio) e prende la sua posizione finale: il primo eliminato è ultimo. Vince chi resta vivo (🏆 1°).
- In basso, sempre nel terzo inferiore dello schermo, il tavolo con i dadi 3D (three.js): luci, ombre, rimbalzi e rotolamento, con suono sintetizzato.
  - **Doppio tap** sul tavolo: i dadi vengono raccolti (spariscono sotto la nebbia, il tiro precedente non si rivede) e dopo 1 secondo vengono lanciati. Il più alto finisce sempre a sinistra; sotto ogni dado c'è il valore. Dal D10 in su i numeri da 1 a 9 hanno lo 0 davanti (07).
  - 1 secondo dopo il lancio la **nebbia** copre i dadi. Tieni premuto **Scopri** (in fondo, lontano dai dadi) per 1 secondo: quando la barra è piena la nebbia si dirada e i dadi restano visibili per 3 secondi. Se esce la coppia **2 e 1**, partono i fuochi d'artificio.
  - **Storico**: gli ultimi 5 lanci.
  - Quando togli una vita a un giocatore parte il suono del colpo; quando arriva a 0 vite, quello dell'eliminazione.
  - Menu: suoni on/off, ricomincia con gli stessi giocatori, nuova partita.
- La partita resta salvata sul dispositivo e l'app funziona offline.

## Avvio in locale

Nessuna build: basta servire la cartella.

```bash
python3 -m http.server 8000
```

Poi apri http://localhost:8000 e, dal telefono, "Aggiungi a schermata Home".

## Crediti

- [three.js](https://threejs.org) (licenza MIT), incluso in `vendor/` in versione ridotta.
- Font [Outfit](https://fonts.google.com/specimen/Outfit) (SIL Open Font License), incluso in `fonts/`.
