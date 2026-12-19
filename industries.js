/* 10 gotowych branż + pusty szablon do wypełnienia przez studentów.
   Zadanie: [nazwa, nakład 1–3, wartość, częstotliwość 3–6, konsekwencja A/B/C/D, [[kompetencja, poziom], …], kompetencja rosnąca]
   Szkolenia: dla każdej kompetencji lista numerów metod (komórka x/y/z bierze wartości metody). */
(function (root) {
  'use strict';
  const STD = [
    ['Instruktaż na stanowisku', 2, 1, 'P'],
    ['Coaching', 2, 2, 'P'],
    ['E-learning', 1, 2, '-'],
    ['Szkolenie zewnętrzne', 1, 4, 'S'],
    ['Warsztaty grupowe', 2, 3, 'S'],
    ['Samokształcenie', 3, 1, '-']
  ];
  const RAW = [
    { id: 'handel', name: 'Handel detaliczny', firm: 'Sieć sklepów „Koszyk”',
      pos: ['Sprzedawca', 'Kierownik zmiany', 'Kierownik sklepu'],
      comps: ['Komunikatywność', 'Obsługa klienta', 'Znajomość asortymentu', 'Obsługa kasy i systemów', 'Organizacja pracy', 'Rozwiązywanie problemów', 'Przywództwo', 'Planowanie', 'Analiza danych sprzedażowych', 'Negocjacje'],
      train: [[1, 4], [0, 4], [0, 2, 5], [0, 2], [0, 1], [1, 4], [1, 3], [2, 3, 5], [2, 3], [3, 4]],
      tasks: [
        [['Obsługa klienta przy kasie', 1, 2, 6, 'B', [[3, 2], [1, 1]], 3], ['Doradztwo przy półce', 2, 3, 5, 'A', [[2, 2], [0, 2], [1, 2]], 2], ['Przyjęcie i wykładanie towaru', 2, 2, 5, 'B', [[4, 1], [2, 1]], 4], ['Obsługa reklamacji', 2, 4, 3, 'D', [[1, 2], [5, 2], [0, 2]], 5]],
        [['Układanie grafiku zmiany', 2, 4, 4, 'C', [[7, 2], [4, 3]], 7], ['Rozwiązywanie konfliktów z klientem', 2, 5, 4, 'D', [[1, 3], [5, 3], [0, 3]], 0], ['Wdrażanie nowych pracowników', 3, 6, 3, 'A', [[6, 2], [0, 3], [2, 3]], 6], ['Kontrola stanów i zamówień', 2, 5, 4, 'C', [[8, 2], [2, 3], [3, 3]], 8]],
        [['Planowanie budżetu sklepu', 3, 9, 3, 'C', [[7, 4], [8, 4], [9, 3]], 8], ['Negocjacje z dostawcami lokalnymi', 2, 8, 3, 'A', [[9, 3], [0, 4], [2, 4]], 9], ['Zarządzanie zespołem sklepu', 3, 10, 3, 'D', [[6, 4], [0, 4], [5, 4]], 6], ['Analiza wyników i działania naprawcze', 2, 7, 4, 'C', [[8, 4], [5, 4], [7, 3]], 7]]
      ] },
    { id: 'gastro', name: 'Gastronomia', firm: 'Restauracja „Pod Lipą”',
      pos: ['Kelner', 'Szef sali', 'Kierownik restauracji'],
      comps: ['Komunikatywność', 'Obsługa gościa', 'Znajomość menu i win', 'Praca pod presją czasu', 'Higiena i bezpieczeństwo żywności', 'Organizacja pracy', 'Przywództwo', 'Kontrola kosztów', 'Planowanie', 'Rozwiązywanie konfliktów'],
      train: [[1, 4], [0, 4], [0, 2, 5], [0, 1], [2, 3], [0, 1], [1, 3], [2, 3], [3, 5], [1, 4]],
      tasks: [
        [['Przyjmowanie zamówień', 1, 2, 6, 'B', [[1, 2], [2, 1]], 2], ['Doradztwo w wyborze dań', 2, 3, 5, 'A', [[2, 2], [0, 2]], 0], ['Obsługa sali w godzinach szczytu', 2, 4, 4, 'C', [[3, 2], [5, 1], [1, 2]], 3], ['Przygotowanie sali i zastawy', 1, 1, 5, 'B', [[4, 1], [5, 1]], 5]],
        [['Koordynacja kelnerów w szczycie', 2, 5, 4, 'C', [[6, 2], [3, 3], [5, 3]], 6], ['Obsługa skarg gości', 2, 5, 4, 'D', [[9, 2], [1, 3], [0, 3]], 9], ['Szkolenie nowych kelnerów', 3, 6, 3, 'A', [[6, 2], [2, 3], [0, 3]], 6], ['Rozliczenie zmiany', 2, 4, 4, 'C', [[7, 2], [5, 2]], 7]],
        [['Planowanie menu i kosztów', 3, 9, 3, 'C', [[7, 4], [8, 3], [2, 4]], 8], ['Kontrola standardów sanitarnych', 2, 8, 3, 'D', [[4, 4], [5, 4]], 5], ['Zarządzanie zespołem kuchni i sali', 3, 10, 3, 'D', [[6, 4], [9, 3], [0, 4]], 6], ['Organizacja imprez okolicznościowych', 2, 7, 4, 'A', [[8, 3], [1, 4], [3, 4]], 8]]
      ] },
    { id: 'it', name: 'IT – software house', firm: 'Software house „Bajt”',
      pos: ['Młodszy programista', 'Programista', 'Lider zespołu'],
      methods: [['Code review z seniorem', 2, 1, 'P'], ['Coaching', 2, 2, 'P'], ['Kurs online', 1, 2, '-'], ['Certyfikacja zewnętrzna', 1, 4, 'S'], ['Hackathon / warsztaty', 2, 3, 'S'], ['Samodzielna nauka', 3, 1, '-']],
      comps: ['Programowanie', 'Testowanie', 'Narzędzia (Git, CI)', 'Analiza wymagań', 'Komunikacja w zespole', 'Rozwiązywanie problemów', 'Architektura systemów', 'Mentoring', 'Zarządzanie projektem', 'Kontakt z klientem'],
      train: [[0, 2, 5], [0, 2], [0, 2], [1, 4], [1, 4], [0, 4], [3, 5], [1, 3], [2, 3], [1, 4]],
      tasks: [
        [['Poprawianie błędów zgłoszonych przez klienta', 1, 2, 6, 'B', [[0, 2], [2, 1], [9, 1]], 0], ['Pisanie testów', 2, 2, 5, 'A', [[1, 2], [0, 1]], 1], ['Implementacja prostych funkcji', 2, 4, 5, 'C', [[0, 2], [5, 2], [2, 2]], 5], ['Udział w planowaniu sprintu', 1, 1, 4, 'A', [[4, 1], [3, 1], [8, 1]], 4]],
        [['Implementacja modułu', 2, 6, 4, 'C', [[0, 3], [5, 3], [1, 2]], 0], ['Code review kolegów', 2, 4, 4, 'A', [[0, 3], [7, 1], [4, 2]], 7], ['Doprecyzowanie wymagań z analitykiem', 2, 5, 4, 'D', [[3, 2], [4, 3], [6, 1]], 3], ['Usuwanie awarii produkcyjnej', 3, 7, 3, 'D', [[5, 3], [2, 3], [0, 3]], 5]],
        [['Projekt architektury systemu', 3, 10, 3, 'C', [[6, 3], [0, 4], [5, 4]], 6], ['Planowanie sprintów', 2, 8, 3, 'C', [[8, 3], [3, 3], [4, 4]], 8], ['Mentoring zespołu', 2, 7, 4, 'A', [[7, 3], [4, 4], [0, 4]], 7], ['Prezentacja rozwiązania klientowi', 2, 9, 3, 'D', [[9, 3], [3, 4], [4, 4]], 9]]
      ] },
    { id: 'bank', name: 'Bankowość', firm: 'Bank Bałtycki – oddział',
      pos: ['Doradca klienta', 'Doradca kredytowy', 'Dyrektor oddziału'],
      comps: ['Komunikatywność', 'Znajomość produktów bankowych', 'Obsługa systemów bankowych', 'Przepisy i procedury', 'Sprzedaż', 'Analiza finansowa', 'Ocena ryzyka', 'Negocjacje', 'Przywództwo', 'Planowanie'],
      train: [[1, 4], [0, 2], [0, 2], [2, 3], [1, 4], [3, 5], [2, 3], [1, 4], [1, 3], [3, 5]],
      tasks: [
        [['Otwieranie rachunków', 1, 2, 6, 'B', [[2, 2], [3, 1]], 2], ['Informowanie o produktach', 2, 3, 5, 'A', [[1, 2], [0, 2]], 1], ['Sprzedaż karty lub lokaty', 2, 4, 4, 'A', [[4, 2], [0, 2], [1, 1]], 4], ['Weryfikacja dokumentów klienta', 1, 2, 5, 'D', [[3, 2], [2, 1]], 3]],
        [['Analiza zdolności kredytowej', 2, 6, 4, 'C', [[5, 2], [6, 2], [3, 3]], 5], ['Sprzedaż kredytu', 2, 5, 4, 'A', [[4, 3], [1, 3], [0, 3]], 4], ['Obsługa klienta firmowego', 3, 7, 3, 'D', [[1, 3], [7, 2], [5, 2]], 7], ['Rozpatrywanie reklamacji', 2, 4, 4, 'D', [[3, 3], [0, 3]], 0]],
        [['Realizacja planu sprzedaży oddziału', 3, 9, 3, 'C', [[9, 3], [8, 3], [4, 4]], 9], ['Decyzje kredytowe w limicie', 2, 8, 3, 'D', [[6, 4], [5, 4], [3, 4]], 6], ['Negocjacje z kluczowym klientem', 2, 10, 3, 'A', [[7, 4], [0, 4], [1, 4]], 7], ['Rozwój zespołu oddziału', 2, 7, 4, 'A', [[8, 3], [0, 4], [9, 3]], 8]]
      ] },
    { id: 'logistyka', name: 'Logistyka i magazyn', firm: 'Centrum dystrybucyjne „Trasa”',
      pos: ['Magazynier', 'Brygadzista', 'Kierownik magazynu'],
      comps: ['Obsługa wózka i sprzętu', 'BHP', 'Obsługa systemu magazynowego', 'Dokładność i kontrola jakości', 'Organizacja pracy', 'Komunikacja', 'Przywództwo', 'Planowanie', 'Optymalizacja procesów', 'Współpraca z przewoźnikami'],
      train: [[0, 3], [2, 3], [0, 2], [0, 1], [0, 1], [1, 4], [1, 3], [2, 5], [3, 4], [1, 4]],
      tasks: [
        [['Kompletacja zamówień', 2, 3, 6, 'B', [[2, 2], [3, 2]], 2], ['Rozładunek dostaw', 2, 2, 5, 'D', [[0, 2], [1, 2], [9, 1]], 0], ['Inwentaryzacja', 1, 2, 4, 'A', [[3, 2], [2, 1]], 3], ['Pakowanie i etykietowanie', 1, 1, 5, 'B', [[3, 1], [4, 1]], 4]],
        [['Przydział zadań na zmianie', 2, 5, 4, 'C', [[4, 3], [6, 2], [5, 2]], 6], ['Kontrola BHP na hali', 2, 4, 4, 'D', [[1, 3], [5, 2]], 1], ['Obsługa zwrotów i reklamacji', 2, 5, 4, 'A', [[3, 3], [2, 3], [5, 3]], 5], ['Szkolenie nowych magazynierów', 3, 6, 3, 'A', [[6, 2], [0, 3], [1, 3]], 6]],
        [['Planowanie mocy i grafików', 3, 9, 3, 'C', [[7, 4], [4, 4], [8, 3]], 7], ['Optymalizacja układu magazynu', 3, 10, 3, 'C', [[8, 3], [2, 4], [7, 3]], 8], ['Negocjacje z przewoźnikami', 2, 8, 3, 'A', [[9, 3], [5, 4]], 9], ['Zarządzanie zespołem magazynu', 2, 7, 4, 'D', [[6, 4], [5, 4], [1, 4]], 6]]
      ] },
    { id: 'hotel', name: 'Hotelarstwo', firm: 'Hotel „Nadmorski”',
      pos: ['Recepcjonista', 'Kierownik recepcji', 'Dyrektor hotelu'],
      comps: ['Komunikatywność', 'Języki obce', 'System rezerwacji', 'Obsługa gościa', 'Organizacja pracy', 'Rozwiązywanie problemów', 'Sprzedaż usług', 'Przywództwo', 'Zarządzanie przychodami', 'Planowanie'],
      train: [[1, 4], [2, 3, 5], [0, 2], [0, 4], [0, 1], [1, 4], [1, 4], [1, 3], [2, 3], [3, 5]],
      tasks: [
        [['Zameldowanie i wymeldowanie gości', 1, 2, 6, 'B', [[2, 2], [3, 1]], 2], ['Obsługa gości zagranicznych', 2, 3, 5, 'A', [[1, 2], [0, 2]], 1], ['Rezerwacje telefoniczne', 1, 2, 5, 'B', [[2, 1], [0, 2]], 0], ['Informowanie o usługach hotelu', 2, 4, 4, 'A', [[6, 2], [3, 2], [0, 1]], 6]],
        [['Rozwiązywanie skarg gości', 2, 5, 4, 'D', [[5, 2], [3, 3], [0, 3]], 5], ['Grafik recepcji', 2, 4, 4, 'C', [[4, 3], [7, 2]], 4], ['Obsługa grup i konferencji', 3, 7, 3, 'C', [[1, 3], [2, 3], [4, 3]], 1], ['Sprzedaż pakietów dodatkowych', 2, 6, 4, 'A', [[6, 3], [0, 3]], 6]],
        [['Strategia cenowa hotelu', 3, 10, 3, 'C', [[8, 3], [9, 3], [2, 4]], 8], ['Kierowanie zespołem hotelu', 3, 9, 3, 'D', [[7, 4], [0, 4], [5, 3]], 7], ['Pozyskiwanie klientów biznesowych', 2, 8, 3, 'A', [[6, 4], [1, 4], [0, 4]], 6], ['Plan remontów i inwestycji', 2, 7, 4, 'C', [[9, 3], [4, 4], [8, 3]], 9]]
      ] },
    { id: 'produkcja', name: 'Produkcja', firm: 'Zakład „Metalplast”',
      pos: ['Operator maszyn', 'Mistrz zmiany', 'Kierownik produkcji'],
      comps: ['Obsługa maszyn', 'BHP', 'Dokumentacja techniczna', 'Kontrola jakości', 'Drobne naprawy i konserwacja', 'Komunikacja', 'Przywództwo', 'Doskonalenie procesów (lean)', 'Planowanie produkcji', 'Analiza danych'],
      train: [[0, 1], [2, 3], [0, 5], [0, 2], [0, 3], [1, 4], [1, 3], [3, 4], [2, 3], [2, 5]],
      tasks: [
        [['Obsługa linii produkcyjnej', 2, 3, 6, 'B', [[0, 2], [1, 2]], 0], ['Przezbrojenie maszyny', 2, 3, 4, 'C', [[0, 2], [2, 2], [4, 1]], 2], ['Kontrola jakości wyrobów', 1, 2, 5, 'D', [[3, 2], [2, 1]], 3], ['Codzienna konserwacja stanowiska', 1, 1, 5, 'B', [[4, 1], [1, 1]], 4]],
        [['Rozdział pracy na zmianie', 2, 5, 4, 'C', [[6, 2], [8, 2], [5, 2]], 6], ['Usuwanie awarii', 3, 6, 3, 'D', [[4, 3], [0, 3], [2, 3]], 4], ['Odprawy i kontrola BHP', 1, 3, 5, 'D', [[1, 3], [5, 2]], 5], ['Analiza przyczyn wad', 2, 5, 4, 'A', [[3, 3], [7, 2], [9, 2]], 7]],
        [['Tygodniowy plan produkcji', 3, 9, 3, 'C', [[8, 4], [9, 3]], 9], ['Wdrażanie usprawnień lean', 3, 10, 3, 'C', [[7, 4], [6, 3], [3, 4]], 7], ['Zarządzanie zespołem mistrzów', 2, 8, 3, 'D', [[6, 4], [5, 4]], 6], ['Raport wskaźników dla zarządu', 2, 7, 4, 'A', [[9, 4], [5, 4]], 9]]
      ] },
    { id: 'contact', name: 'Contact center', firm: 'Infolinia „Halo24”',
      pos: ['Konsultant', 'Lider zespołu', 'Kierownik contact center'],
      comps: ['Komunikatywność', 'Obsługa systemu CRM', 'Znajomość oferty', 'Odporność na stres', 'Sprzedaż przez telefon', 'Rozwiązywanie problemów', 'Przywództwo', 'Analiza wskaźników', 'Coaching pracowników', 'Planowanie'],
      train: [[1, 4], [0, 2], [0, 2, 5], [1, 4], [0, 1, 4], [1, 4], [1, 3], [2, 3], [3, 4], [2, 5]],
      tasks: [
        [['Obsługa połączeń przychodzących', 1, 2, 6, 'B', [[0, 2], [1, 1]], 1], ['Rozmowy sprzedażowe', 2, 4, 5, 'A', [[4, 2], [2, 2], [0, 2]], 4], ['Rozmowa z trudnym klientem', 2, 3, 4, 'D', [[3, 2], [5, 1], [0, 2]], 3], ['Rejestracja zgłoszeń w CRM', 1, 1, 5, 'B', [[1, 2], [2, 1]], 2]],
        [['Odsłuchy i informacja zwrotna', 2, 5, 4, 'A', [[8, 2], [0, 3]], 8], ['Przejmowanie eskalacji', 2, 5, 4, 'D', [[5, 3], [3, 3], [2, 3]], 5], ['Monitorowanie wskaźników zespołu', 2, 4, 4, 'C', [[7, 2], [1, 3]], 7], ['Prowadzenie odpraw zespołu', 1, 3, 5, 'A', [[6, 2], [0, 3]], 6]],
        [['Planowanie obsady', 3, 9, 3, 'C', [[9, 3], [7, 4]], 9], ['Rozwój liderów', 2, 8, 3, 'A', [[8, 4], [6, 4]], 8], ['Kampania sprzedażowa', 3, 10, 3, 'C', [[4, 4], [7, 4], [6, 3]], 4], ['Zarządzanie w sytuacji kryzysowej', 2, 7, 4, 'D', [[5, 4], [3, 4], [9, 3]], 5]]
      ] },
    { id: 'budowa', name: 'Budownictwo', firm: 'Firma budowlana „Fundament”',
      pos: ['Technik budowlany', 'Kierownik robót', 'Kierownik budowy'],
      comps: ['Czytanie projektów', 'BHP na budowie', 'Technologia robót', 'Przepisy budowlane', 'Kosztorysowanie', 'Komunikacja', 'Przywództwo', 'Harmonogramowanie', 'Negocjacje', 'Rozwiązywanie problemów'],
      train: [[0, 5], [2, 3], [0, 1], [2, 3], [3, 5], [1, 4], [1, 3], [2, 3], [1, 4], [0, 1]],
      tasks: [
        [['Odbiór materiałów na budowie', 1, 2, 5, 'D', [[2, 1], [0, 2]], 0], ['Pomiary i wytyczenia', 2, 3, 5, 'C', [[0, 2], [2, 2]], 2], ['Prowadzenie dziennika budowy', 1, 2, 6, 'A', [[3, 2], [0, 1]], 3], ['Nadzór nad brygadą', 2, 4, 4, 'D', [[1, 2], [5, 2], [2, 2]], 5]],
        [['Koordynacja brygad', 2, 5, 4, 'C', [[6, 2], [7, 2], [5, 3]], 6], ['Kosztorys robót', 2, 5, 4, 'A', [[4, 2], [0, 3], [2, 3]], 4], ['Odbiory częściowe i jakość', 2, 6, 4, 'D', [[2, 3], [3, 3]], 3], ['Rozwiązywanie problemów technicznych', 3, 7, 3, 'C', [[9, 2], [2, 3], [0, 3]], 9]],
        [['Harmonogram całej inwestycji', 3, 9, 3, 'C', [[7, 4], [4, 3], [8, 3]], 7], ['Negocjacje z podwykonawcami', 2, 8, 3, 'A', [[8, 3], [4, 4], [5, 4]], 8], ['Odbiory z inspektorem nadzoru', 2, 8, 3, 'D', [[3, 4], [5, 3], [1, 3]], 3], ['Kierowanie budową', 3, 10, 3, 'D', [[6, 4], [9, 4], [1, 4]], 6]]
      ] },
    { id: 'marketing', name: 'Agencja marketingowa', firm: 'Agencja kreatywna „Iskra”',
      pos: ['Specjalista social media', 'Account manager', 'Dyrektor ds. klientów'],
      comps: ['Copywriting', 'Grafika i narzędzia', 'Analityka internetowa', 'Kreatywność', 'Komunikacja z klientem', 'Organizacja pracy', 'Prezentowanie', 'Strategia marki', 'Przywództwo', 'Budżetowanie kampanii'],
      train: [[2, 5], [0, 2], [2, 3], [1, 4], [1, 4], [0, 1], [1, 4], [3, 5], [1, 3], [2, 3]],
      tasks: [
        [['Publikowanie postów', 1, 2, 6, 'B', [[0, 2], [1, 1]], 0], ['Przygotowanie grafik', 2, 3, 5, 'A', [[1, 2], [3, 2]], 1], ['Raport z kampanii', 2, 3, 4, 'C', [[2, 2], [5, 1]], 2], ['Moderowanie komentarzy', 1, 2, 5, 'D', [[4, 2], [0, 1]], 4]],
        [['Brief i kontakt z klientem', 2, 5, 4, 'D', [[4, 3], [5, 2]], 4], ['Prezentacja kampanii', 2, 6, 4, 'A', [[6, 2], [3, 3], [0, 2]], 6], ['Koordynacja zespołu kreatywnego', 2, 5, 4, 'C', [[5, 3], [8, 2]], 8], ['Optymalizacja kampanii płatnych', 3, 7, 3, 'C', [[2, 3], [9, 2]], 9]],
        [['Strategia marki klienta', 3, 10, 3, 'C', [[7, 3], [3, 4], [2, 4]], 7], ['Prezentacja dla nowego klienta', 2, 9, 3, 'A', [[6, 4], [7, 3], [4, 4]], 6], ['Zarządzanie budżetem klienta', 2, 8, 3, 'D', [[9, 4], [5, 4]], 9], ['Kierowanie zespołem agencji', 2, 7, 4, 'D', [[8, 4], [4, 4]], 8]]
      ] }
  ];

  function build(r) {
    const methods = (r.methods || STD);
    return {
      id: r.id, name: r.name, firm: r.firm,
      comps: r.comps.slice(),
      methods: methods.map((m) => m[0]),
      train: r.comps.map((_, c) => methods.map((m, mi) => (r.train[c].includes(mi) ? { x: m[1], y: m[2], z: m[3] } : null))),
      levels: r.pos.map((name, li) => ({
        name,
        tasks: r.tasks[li].map((t) => ({ name: t[0], effort: t[1], value: t[2], freq: t[3], cons: t[4], consText: '', req: t[5].map((x) => x.slice()), grow: t[6] }))
      }))
    };
  }

  function blank() {
    const nc = 8;
    return {
      id: 'wlasna', name: 'Własna branża', firm: '',
      comps: Array.from({ length: nc }, () => ''),
      methods: STD.map((m) => m[0]),
      train: Array.from({ length: nc }, () => STD.map(() => null)),
      levels: [['', 1, 3], ['', 3, 5], ['', 6, 8]].map(([name, , v]) => ({
        name,
        tasks: Array.from({ length: 4 }, () => ({ name: '', effort: 2, value: v, freq: 4, cons: 'A', consText: '', req: [[0, 1], [1, 1]], grow: null }))
      }))
    };
  }

  const api = { list: RAW.map(build), blank, STD };
  root.ZT_INDUSTRIES = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
