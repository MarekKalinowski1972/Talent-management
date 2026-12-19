# Zarządzanie talentami – wersja komputerowa

Gra dydaktyczna o ścieżce kariery, kompetencjach i szkoleniach (opracował Marek Kalinowski, części 1 i 2).
Gracze wypełniają karty zadań i szkoleń (część 1) i grają w stworzonym przez siebie środowisku pracy (część 2).

Na żywo: https://zarzadzanie-talentami.vercel.app (wdrażane automatycznie z gałęzi `main`)

## Co jest w środku

| Plik | Zawartość |
|---|---|
| `index.html` | strona i style |
| `app.js` | interfejs: lobby, edytor branży, plansze, akcje, pomoc „I” i „?”, synchronizacja |
| `engine.js` | silnik gry – wszystkie zasady (wspólny dla przeglądarki i testów) |
| `industries.js` | 10 gotowych branż + pusty szablon „Własna branża” |
| `supabase/zt_rooms.sql` | tabela pokoi i funkcje w projekcie Supabase „Moje gry” |
| `test/sim.js` | testy reguł i symulacje rozgrywek botami |
| `test/e2e.py` | testy w przeglądarce (jedno i kilka urządzeń; serwer podmieniony na pamięć) |

Bez kroku budowania – zwykłe pliki statyczne.

## Tryby gry

- **Jedno urządzenie** – stan w przeglądarce, działa bez internetu po załadowaniu.
- **Kilka urządzeń** – prowadzący tworzy grę i dostaje 5-znakowy kod, studenci dołączają na swoich urządzeniach.
  Stan gry jest w Supabase (`zt_rooms`), zapis z kontrolą wersji (`zt_put`), powiadomienia przez kanał Realtime, a w razie jego braku odpytywanie co kilka sekund.
  Gracze komputerowi wykonują ruchy z urządzenia prowadzącego.

## Ustawienia domyślne wersji komputerowej

Tam, gdzie zasady papierowe milczą, przyjęto (wszystko zmienne w lobby):

- 8 rund, 8 🅽 na rundę, częstotliwość zadań odnawiana co rundę;
- wartość zadania dostaje gracz i firma; kara D odejmuje punkty firmie;
- pomocnik w zespole płaci 1 🅽 i dostaje 1 pkt; kompetencje w zespole się nie sumują (liczy się najwyższy poziom);
- awans I→II: 3 zadania szczebla I (2 różne, 1 bez kary) + gotowość do 2 zadań szczebla II z brakiem najwyżej 1 poziomu;
- awans II→III: to samo na szczeblu II + co najmniej raz praca w zespole;
- lider pierwszej rundy losowany, potem przechodzi na kolejnego gracza; wsparcie przy szkoleniach oznaczone „P” (przełożony).

## Testy

```
npm test                 # reguły + 2000 symulowanych gier
python3 test/e2e.py      # przeglądarka (Playwright + Chrome)
```
