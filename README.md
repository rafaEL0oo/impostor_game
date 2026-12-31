# Impostor

Gra po polsku na minimum trzy telefony. Gospodarz również losuje rolę. W grupie od sześciu osób można ustawić do trzech impostorów.

## Uruchamianie

Projekt korzysta z React, Vite i Firebase Realtime Database. Sprawdzono na Node.js 22.14.

```sh
npm ci
npm test
npm run dev -- --host 0.0.0.0 --port 5187
```

Na telefonach połączonych z tym samym Wi-Fi otwórz adres Network z terminala. Na komputerze gospodarza też użyj adresu Network, aby kod QR zawierał adres dostępny z innych urządzeń. Gra wymaga internetu. Serwer developerski uruchamiaj wyłącznie w zaufanej sieci lokalnej.

## Rozgrywka

1. Utwórz pokój. Inni gracze wpisują kod, otwierają link lub skanują QR.
2. Rozdaj karty. Każdy prywatnie odczytuje własną rolę i potwierdza gotowość. Gra losuje hasło i jedną z dwóch wskazówek. Wszyscy impostorzy widzą tę samą wskazówkę. W danym pokoju gra wyczerpuje talię przed ponownym użyciem hasła.
3. Po kolei mówcie po jednym skojarzeniu i przekazujcie turę. Gospodarz może pominąć turę lub przerwać rundę, np. gdy ktoś się rozłączy.
4. Od pierwszej wypowiedzi do otwarcia głosowania każdy impostor może raz zgadnąć hasło na swojej karcie. Poprawna odpowiedź kończy rundę. Wielkość liter i znaki diakrytyczne są pomijane.
5. Po kolejce gospodarz otwiera głosowanie albo uruchamia następną kolejkę. Każdy wskazuje tyle różnych osób, ilu jest impostorów. Grupa wygrywa, gdy każdy impostor ma więcej głosów niż dowolny zwykły gracz. Remis na granicy miejsc daje wygraną impostorom.
6. Następna runda zachowuje skład. Powrót do poczekalni pozwala go zmienić. Zamknięcie pokoju usuwa jego dane z bazy.

## Dane i publikacja

Talia jest w src/deck.js. Do każdego hasła dopisz dwie wskazówki, oddzielone znakiem |. Po zmianie uruchom npm test.

Domyślnie używana jest instancja Firebase gry Szpieg. Impostor zapisuje tylko własne pokoje pod games/impostor_v1_KOD. Opcjonalna zmienna VITE_DATABASE_URL pozwala podmienić instancję. Po odświeżeniu tej samej karty przeglądarki wraca jej uczestnik.

Wersja do gry w zaufanym gronie. Widok uczestnika ukrywa pozostałe karty, ale logika i kontrola uprawnień działają w przeglądarce. Transakcje mogą pobierać stan całego pokoju. Dla ochrony przed celowym podglądaniem i modyfikacją gry potrzebne są serwerowa obsługa ról i oddzielne reguły dostępu.

npm run build tworzy katalog dist z względnymi ścieżkami do plików. Zaproszenia używają fragmentu #pokoj=KOD, więc działają również w podkatalogu hostingu statycznego.
