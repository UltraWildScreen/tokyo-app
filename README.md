# Tokyo

> quando dimentichi i dadi a casa

PWA per giocare a Tokyo con gli amici senza dadi fisici: lancio dei dadi sul telefono e tabellone dei punteggi.

## Funzioni

- **Schermata iniziale** con due dadi animati sullo sfondo (vengono lanciati, restano fermi 2 secondi, poi ripartono).
- Lista giocatori con nome e **penalità** (default 0, regolabile con − / +). La penalità riduce i punti vita di partenza: non può essere negativa né arrivare al totale delle vite (se abbassi le vite, le penalità fuori scala si abbassano da sole).
- Pulsante **+** per aggiungere giocatori, **✕** per rimuoverli (minimo 2).
- Scelta del **dado** (per ora solo D6) e dei **punti vita iniziali** (default 5, sono anche il massimo: non si può curare oltre), poi **Avvia**.
- **Schermata di gioco**: punti vita dei giocatori in alto, dadi in basso.
  - **Doppio tap** sui dadi: dopo 1 secondo vengono lanciati. Il dado più alto è sempre a sinistra e sotto ogni dado, leggermente sovrapposto, c'è scritto il valore tirato.
  - 2 secondi dopo il lancio la **nebbia** copre i dadi: tieni premuto **Scopri** per 2 secondi: la nebbia si dirada piano e i dadi restano scoperti per 3 secondi, poi la nebbia torna. Se lasci prima, la nebbia si richiude.
  - **Storico lanci**: gli ultimi 5 tiri.
  - Si parte dai punti vita iniziali e si scende: chi arriva a 0 è eliminato (nome in grigio) e prende la sua posizione finale — il primo eliminato è ultimo. Vince chi resta vivo (🏆 1°).
  - Il tabellone è bloccato per evitare tocchi accidentali: premi **Segna punti** per modificarlo e **Fatto** per bloccarlo di nuovo.
  - Si gioca con 2 dadi.
  - Menu (☰): ricomincia con gli stessi giocatori, nuova partita.
- La partita viene salvata sul dispositivo e funziona offline (service worker).

## Avvio in locale

Nessuna build: basta servire la cartella.

```bash
python3 -m http.server 8000
```

Poi apri http://localhost:8000 e, dal telefono, "Aggiungi a schermata Home".
