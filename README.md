# Tokyo

> quando dimentichi i dadi a casa

PWA per giocare a Tokyo con gli amici senza dadi fisici: lancio dei dadi sul telefono e tabellone dei punteggi.

## Funzioni

- **Schermata iniziale** con due dadi animati sullo sfondo (vengono lanciati, restano fermi 2 secondi, poi ripartono).
- Lista giocatori con nome e **penalità** (default 0, regolabile con − / +). La penalità riduce i punti vita di partenza.
- Pulsante **+** per aggiungere giocatori, **✕** per rimuoverli (minimo 2).
- Scelta del **dado** (per ora solo D6) e dei **punti vita iniziali**, poi **Avvia**.
- **Schermata di gioco**: punteggi (❤️ vita, ⭐ punti) in alto, dadi in basso.
  - **Doppio tap** sui dadi: dopo 1 secondo vengono lanciati.
  - Il tabellone è bloccato per evitare tocchi accidentali: premi **Segna punti** per modificarlo e **Fatto** per bloccarlo di nuovo.
  - Menu (☰): numero di dadi, ricomincia con gli stessi giocatori, nuova partita.
- La partita viene salvata sul dispositivo e funziona offline (service worker).

## Avvio in locale

Nessuna build: basta servire la cartella.

```bash
python3 -m http.server 8000
```

Poi apri http://localhost:8000 e, dal telefono, "Aggiungi a schermata Home".
