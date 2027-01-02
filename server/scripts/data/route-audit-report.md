# Full 77-Route Map & Stop Coordinate Audit Report

Generated: 2027-01-02T10:26:12.765Z

## Summary

- **Active routes audited:** 77
  - **Reliable (drawn solid):** 41 (including confirmed `X-23` KML trace, untouched)
  - **Unreliable (drawn dashed as "unverified"):** 36
- **Active stops audited:** 620
  - **Trusted coordinates:** 326 (3 flagged as severe spatial outliers below)
  - **Missing or untrusted coordinates:** 294
  - **Total rows in `missing-stops.csv`:** 297 (294 missing/untrusted + 3 spatial outliers)

---

## 1. Stops With No, Untrusted, or Outlier Coordinates (Sorted by Routes Affected)

Each stop is listed **once**. Fill `lat,lng` in `server/scripts/data/missing-stops.csv` and run `node server/scripts/import-stops-csv.js` (dry-run by default) then `--apply`.

| # | Stop Name | Slug | Status / Reason | Routes Count | Affected Routes |
|---|---|---|---|---:|---|
| 1 | Drigh Road Stop | `drigh-road-stop` | unresolved | 20 | 16 (mini_bus), 51 (Thatta) (other), 55 (other), 7 Star (coach), 9-C (other), AL-Qadri (coach), D-1 (mini_bus), D-11 (mini_bus), D-7 (mini_bus), DD01 (double_decker), EV-1 (ev_bus), Marwat (coach), Muslim (coach), R-1 (pink_bus), R-1 (red_bus), R-2 (pink_bus), R-2 (red_bus), R-9 (pink_bus), R-9 (red_bus), W-18 (mini_bus) |
| 2 | Akhtar Colony | `akhtar-colony` | interpolated | 17 | Abdullah (coach), C-1 (mini_bus), EV-1 (ev_bus), F-11 (mini_bus), H (mini_bus), Ilyas (coach), Imran (coach), Marwat (coach), Mashriq (coach), N-4 (mini_bus), N-5 (mini_bus), R-10 (pink_bus), R-10 (red_bus), R-3 (pink_bus), R-3 (red_bus), SL (mini_bus), W-22 (mini_bus) |
| 3 | Habib Bank | `habib-bank` | needsManual | 16 | 20 (other), 7 Star (coach), 7-C (other), A-25 (mini_bus), A-3 (mini_bus), Bilal (coach), D-1 (mini_bus), D-11 (mini_bus), G-19 (mini_bus), MashAllah (coach), Mashriq (coach), N-5 (mini_bus), X-10 (mini_bus), X-23 (mini_bus), Z-18 (mini_bus), Z-2 (mini_bus) |
| 4 | Chamra Chorangi | `chamra-chorangi` | unresolved | 12 | Bilal (coach), C-1 (mini_bus), D-11 (mini_bus), Marwat (coach), Mashriq (coach), N-4 (mini_bus), N-5 (mini_bus), New Afridi (coach), R-3 (pink_bus), R-3 (red_bus), X-23 (mini_bus), X-8 (mini_bus) |
| 5 | Liaqatabad 10 | `liaqatabad-10` | unresolved | 12 | 7-C (other), A-25 (mini_bus), A-3 (mini_bus), D-1 (mini_bus), D-11 (mini_bus), G-19 (mini_bus), R-3 (pink_bus), R-3 (red_bus), R-4 (red_bus), W-11 (mini_bus), X-10 (mini_bus), X-23 (mini_bus) |
| 6 | Sher Shah | `sher-shah` | unresolved | 12 | 7-C (other), A-3 (mini_bus), Abdullah (coach), G-3 (mini_bus), G-7 (mini_bus), Ilyas (coach), N-4 (mini_bus), N-5 (mini_bus), R-8 (red_bus), X-10 (mini_bus), X-8 (mini_bus), Z-18 (mini_bus) |
| 7 | Itihad Town | `itihad-town` | unresolved | 11 | Abdullah (coach), Bilal (coach), D-11 (mini_bus), G-11 (mini_bus), Ilyas (coach), Mashriq (coach), R-8 (red_bus), W-25 (mini_bus), X-10 (mini_bus), X-8 (mini_bus), Z-18 (mini_bus) |
| 8 | Gulshan Chorangi | `gulshan-chorangi` | interpolated | 10 | A-3 (mini_bus), D-7 (mini_bus), F-11 (mini_bus), G-11 (mini_bus), G-19 (mini_bus), G-27 (mini_bus), Masood (coach), R-2 (pink_bus), R-2 (red_bus), Super Hasanzai (coach) |
| 9 | Jail Chorangi | `jail-chorangi` | unresolved | 10 | 11-C (other), Bilal (coach), EV-3 (ev_bus), F-11 (mini_bus), G-3 (mini_bus), G-7 (mini_bus), Gulistan (coach), Shiraz (coach), Super Hasanzai (coach), W-22 (mini_bus) |
| 10 | Light House | `light-house` | unresolved | 10 | G-3 (mini_bus), Gulistan (coach), Ilyas (coach), Khan (coach), Marwat (coach), MashAllah (coach), Muslim (coach), R-4 (red_bus), Shiraz (coach), W-11 (mini_bus) |
| 11 | Jinnah Hospital | `jinnah-hospital` | suspect-outlier (8.09km medNbr) | 9 | 11-C (other), 9-C (other), C-1 (mini_bus), H (mini_bus), Mashriq (coach), Muslim (coach), N-5 (mini_bus), SL (mini_bus), Super Hasanzai (coach) |
| 12 | Laal Kothi | `laal-kothi` | suspect-outlier (3.48km medNbr) | 9 | 9-C (other), D-1 (mini_bus), D-11 (mini_bus), DD01 (double_decker), EV-1 (ev_bus), R-1 (pink_bus), R-1 (red_bus), R-9 (pink_bus), R-9 (red_bus) |
| 13 | UP Mor | `up-mor` | unresolved | 9 | Khan (coach), R-2 (pink_bus), R-2 (red_bus), R-3 (pink_bus), R-3 (red_bus), R-4 (red_bus), W-18 (mini_bus), W-25 (mini_bus), W-55 (mini_bus) |
| 14 | Petrol Pump | `petrol-pump` | needsManual | 8 | 7 Star (coach), A-25 (mini_bus), A-3 (mini_bus), D-1 (mini_bus), D-11 (mini_bus), W-22 (mini_bus), X-10 (mini_bus), X-23 (mini_bus) |
| 15 | Railway Cantt Station | `railway-cantt-station` | unresolved | 8 | 20 (other), 9-C (other), Muslim (coach), N-5 (mini_bus), SL (mini_bus), Super Hasanzai (coach), X-10 (mini_bus), Z-2 (mini_bus) |
| 16 | Water Pump | `water-pump` | rejected | 8 | 4-L (other), 4-Q (other), A-25 (mini_bus), EV-4 (ev_bus), F-11 (mini_bus), G-11 (mini_bus), R-4 (red_bus), W-11 (mini_bus) |
| 17 | Bara Board | `bara-board` | unresolved | 7 | 20 (other), 7-C (other), G-19 (mini_bus), MashAllah (coach), Mashriq (coach), Z-18 (mini_bus), Z-2 (mini_bus) |
| 18 | Ghareebabad | `ghareebabad` | interpolated | 7 | 7 Star (coach), A-3 (mini_bus), Bilal (coach), D-11 (mini_bus), G-19 (mini_bus), W-22 (mini_bus), X-23 (mini_bus) |
| 19 | Abdullah College | `abdullah-college` | rejected | 6 | G-11 (mini_bus), G-17 (mini_bus), G-27 (mini_bus), W-22 (mini_bus), W-25 (mini_bus), W-55 (mini_bus) |
| 20 | Bilal Chorangi | `bilal-chorangi` | unresolved | 6 | Bilal (coach), D-11 (mini_bus), Marwat (coach), Mashriq (coach), New Afridi (coach), X-8 (mini_bus) |
| 21 | Ghani Chorangi | `ghani-chorangi` | unresolved | 6 | 7-C (other), A-3 (mini_bus), N-4 (mini_bus), N-5 (mini_bus), New Afridi (coach), X-10 (mini_bus) |
| 22 | Mosamiyat Bus Stop | `mosamiyat-bus-stop` | unresolved | 6 | 11-C (other), EV-3 (ev_bus), G-19 (mini_bus), G-3 (mini_bus), G-7 (mini_bus), Shiraz (coach) |
| 23 | New Sabzi Mandi | `new-sabzi-mandi` | interpolated | 6 | A-25 (mini_bus), A-3 (mini_bus), D-7 (mini_bus), EV-4 (ev_bus), EV-5 (ev_bus), Super Hasanzai (coach) |
| 24 | Shafiq Mor | `shafiq-mor` | interpolated | 6 | G-17 (mini_bus), G-27 (mini_bus), R-2 (pink_bus), R-2 (red_bus), R-4 (red_bus), W-11 (mini_bus) |
| 25 | Bilawal Chorangi | `bilawal-chorangi` | interpolated | 5 | 9-C (other), Gulistan (coach), Marwat (coach), R-11 (red_bus), Super Hasanzai (coach) |
| 26 | Fawwara Chowk | `fawwara-chowk` | interpolated | 5 | DD01 (double_decker), R-1 (pink_bus), R-1 (red_bus), R-9 (pink_bus), R-9 (red_bus) |
| 27 | Johar Chorangi | `johar-chorangi` | unresolved | 5 | EV-3 (ev_bus), G-11 (mini_bus), G-19 (mini_bus), G-27 (mini_bus), Gulistan (coach) |
| 28 | Labour Square | `labour-square` | rejected | 5 | 20 (other), A-25 (mini_bus), Bilal (coach), D-11 (mini_bus), Masood (coach) |
| 29 | Manzil Pump | `manzil-pump` | unresolved | 5 | 51 (Thatta) (other), D-1 (mini_bus), Masood (coach), R-9 (pink_bus), R-9 (red_bus) |
| 30 | Naval Colony | `naval-colony` | rejected | 5 | A-25 (mini_bus), AL-Qadri (coach), N-5 (mini_bus), R-8 (red_bus), X-8 (mini_bus) |
| 31 | No.4 | `no-4` | needsManual | 5 | A-25 (mini_bus), A-3 (mini_bus), D-1 (mini_bus), D-11 (mini_bus), X-23 (mini_bus) |
| 32 | Saeedabad | `saeedabad` | rejected | 5 | 20 (other), G-17 (mini_bus), Ilyas (coach), R-8 (red_bus), Z-18 (mini_bus) |
| 33 | Singer Chorangi | `singer-chorangi` | unresolved | 5 | Bilal (coach), Mashriq (coach), R-2 (pink_bus), R-2 (red_bus), X-8 (mini_bus) |
| 34 | Allah Wali Chorangi | `allah-wali-chorangi` | unresolved | 4 | Marwat (coach), R-9 (pink_bus), R-9 (red_bus), W-22 (mini_bus) |
| 35 | Babar Market | `babar-market` | rejected | 4 | Abdullah (coach), R-12 (red_bus), SL (mini_bus), X-8 (mini_bus) |
| 36 | Bhains Colony Mor | `bhains-colony-mor` | interpolated | 4 | 16 (mini_bus), 51 (Thatta) (other), R-9 (pink_bus), R-9 (red_bus) |
| 37 | Bismillah Hotel | `bismillah-hotel` | rejected | 4 | 20 (other), MashAllah (coach), W-25 (mini_bus), Z-18 (mini_bus) |
| 38 | Chungi | `chungi` | needsManual | 4 | F-11 (mini_bus), G-19 (mini_bus), Imran (coach), W-22 (mini_bus) |
| 39 | Dak Khana | `dak-khana` | rejected | 4 | 7-C (other), G-19 (mini_bus), W-11 (mini_bus), X-10 (mini_bus) |
| 40 | Hub River Road | `hub-river-road` | interpolated | 4 | G-11 (mini_bus), G-27 (mini_bus), Ilyas (coach), X-8 (mini_bus) |
| 41 | Jamali Pull | `jamali-pull` | unresolved | 4 | EV-4 (ev_bus), EV-5 (ev_bus), R-14 (red_bus), Super Hasanzai (coach) |
| 42 | Khayaban-e-Itihad | `khayaban-e-itihad` | interpolated | 4 | EV-1 (ev_bus), R-10 (pink_bus), R-10 (red_bus), X-8 (mini_bus) |
| 43 | Liaqatabad 4 | `liaqatabad-4` | interpolated | 4 | 7 Star (coach), Bilal (coach), X-10 (mini_bus), X-23 (mini_bus) |
| 44 | Maki Masjid | `maki-masjid` | rejected | 4 | 20 (other), MashAllah (coach), Mashriq (coach), Z-2 (mini_bus) |
| 45 | Metro | `metro` | unresolved | 4 | G-11 (mini_bus), MashAllah (coach), N-5 (mini_bus), W-25 (mini_bus) |
| 46 | Murghi Khana | `murghi-khana` | interpolated | 4 | 51 (Thatta) (other), R-12 (red_bus), R-9 (pink_bus), R-9 (red_bus) |
| 47 | Punjab Chorangi | `punjab-chorangi` | unresolved | 4 | 9-C (other), Abdullah (coach), Imran (coach), New Afridi (coach) |
| 48 | Rasheedabad | `rasheedabad` | interpolated | 4 | 20 (other), A-25 (mini_bus), D-11 (mini_bus), New Afridi (coach) |
| 49 | Ziauddin Hospital | `ziauddin-hospital` | rejected | 4 | 7-C (other), G-11 (mini_bus), G-27 (mini_bus), R-11 (red_bus) |
| 50 | 19-D | `19-d` | rejected | 3 | A-25 (mini_bus), Abdullah (coach), D-11 (mini_bus) |
| 51 | 4K Chorangi | `4k-chorangi` | unresolved | 3 | Khan (coach), Masood (coach), W-55 (mini_bus) |
| 52 | American Embassy | `american-embassy` | interpolated | 3 | Gulistan (coach), Imran (coach), Khan (coach) |
| 53 | Avari Tower | `avari-tower` | interpolated | 3 | Muslim (coach), R-1 (pink_bus), R-9 (pink_bus) |
| 54 | Bahria University | `bahria-university` | interpolated | 3 | 51 (Thatta) (other), 55 (other), EV-3 (ev_bus) |
| 55 | Civic Centre | `civic-centre` | interpolated | 3 | 11-C (other), R-3 (pink_bus), R-3 (red_bus) |
| 56 | Clock Tower DHA | `clock-tower-dha` | interpolated | 3 | EV-1 (ev_bus), R-10 (pink_bus), R-10 (red_bus) |
| 57 | Dumba Goth | `dumba-goth` | interpolated | 3 | EV-2 (ev_bus), EV-4 (ev_bus), EV-5 (ev_bus) |
| 58 | Godam Chorangi | `godam-chorangi` | unresolved | 3 | C-1 (mini_bus), N-5 (mini_bus), X-8 (mini_bus) |
| 59 | Gul Ahmed | `gul-ahmed` | unresolved | 3 | Bilal (coach), F-11 (mini_bus), Mashriq (coach) |
| 60 | Malir Session Court | `malir-session-court` | interpolated | 3 | R-12 (red_bus), R-9 (pink_bus), R-9 (red_bus) |
| 61 | Masjid-e-Ayesha | `masjid-e-ayesha` | rejected | 3 | EV-1 (ev_bus), R-10 (pink_bus), R-10 (red_bus) |
| 62 | Mauripur | `mauripur` | unresolved | 3 | AL-Qadri (coach), Imran (coach), R-13 (red_bus) |
| 63 | Mwach Goth | `mwach-goth` | interpolated | 3 | A-25 (mini_bus), G-17 (mini_bus), X-8 (mini_bus) |
| 64 | New Town | `new-town` | rejected | 3 | G-3 (mini_bus), G-7 (mini_bus), Gulistan (coach) |
| 65 | Race Course | `race-course` | rejected | 3 | 9-C (other), Shiraz (coach), X-10 (mini_bus) |
| 66 | Raiksar | `raiksar` | interpolated | 3 | 20 (other), MashAllah (coach), Z-18 (mini_bus) |
| 67 | Safoora Chorangi | `safoora-chorangi` | unresolved | 3 | EV-3 (ev_bus), G-27 (mini_bus), Masood (coach) |
| 68 | Steel Mill Mor | `steel-mill-mor` | interpolated | 3 | 51 (Thatta) (other), R-9 (pink_bus), R-9 (red_bus) |
| 69 | Sun Set Boulevard | `sun-set-boulevard` | interpolated | 3 | Abdullah (coach), N-4 (mini_bus), New Afridi (coach) |
| 70 | Urdu Chowk | `urdu-chowk` | rejected | 3 | Bilal (coach), G-27 (mini_bus), N-5 (mini_bus) |
| 71 | Yousuf Goth | `yousuf-goth` | rejected | 3 | A-25 (mini_bus), G-11 (mini_bus), R-8 (red_bus) |
| 72 | 89 | `89` | interpolated | 2 | Abdullah (coach), X-8 (mini_bus) |
| 73 | Ahsanabad | `ahsanabad` | interpolated | 2 | R-14 (red_bus), W-11 (mini_bus) |
| 74 | Ajmer Nagri | `ajmer-nagri` | unresolved | 2 | W-18 (mini_bus), W-22 (mini_bus) |
| 75 | Aladeen | `aladeen` | interpolated | 2 | D-7 (mini_bus), G-19 (mini_bus) |
| 76 | Baba Mor | `baba-mor` | unresolved | 2 | W-18 (mini_bus), W-22 (mini_bus) |
| 77 | Bacha Jail | `bacha-jail` | interpolated | 2 | 16 (mini_bus), D-1 (mini_bus) |
| 78 | Bhawani Chali | `bhawani-chali` | interpolated | 2 | G-11 (mini_bus), N-4 (mini_bus) |
| 79 | Board Office Station | `board-office-station` | unresolved | 2 | Green Line (brt), Orange Line (brt) |
| 80 | CBM University | `cbm-university` | interpolated | 2 | R-10 (pink_bus), R-10 (red_bus) |
| 81 | Chirag Hotel | `chirag-hotel` | rejected | 2 | Abdullah (coach), SL (mini_bus) |
| 82 | Chowkundi Mor | `chowkundi-mor` | interpolated | 2 | R-9 (pink_bus), R-9 (red_bus) |
| 83 | Disco Mor | `disco-mor` | interpolated | 2 | W-18 (mini_bus), W-22 (mini_bus) |
| 84 | Erum Shopping Mall (Shadman No.2) Station | `erum-shopping-mall-shadman-no-2-station` | unresolved | 2 | Green Line (brt), Orange Line (brt) |
| 85 | Five Star Chorangi Station | `five-star-chorangi-station` | unresolved | 2 | Green Line (brt), Orange Line (brt) |
| 86 | Frontier Mor | `frontier-mor` | interpolated | 2 | D-1 (mini_bus), G-11 (mini_bus) |
| 87 | Garam Chashma | `garam-chashma` | unresolved | 2 | F-11 (mini_bus), G-19 (mini_bus) |
| 88 | Godhra | `godhra` | rejected | 2 | W-11 (mini_bus), W-25 (mini_bus) |
| 89 | Golimar | `golimar` | interpolated | 2 | 7-C (other), G-19 (mini_bus) |
| 90 | Gul City | `gul-city` | interpolated | 2 | G-17 (mini_bus), G-19 (mini_bus) |
| 91 | Gulbai Chowk | `gulbai-chowk` | interpolated | 2 | A-3 (mini_bus), Z-18 (mini_bus) |
| 92 | Hospital Chorangi | `hospital-chorangi` | interpolated | 2 | New Afridi (coach), X-8 (mini_bus) |
| 93 | ICI Bridge | `ici-bridge` | interpolated | 2 | Marwat (coach), X-8 (mini_bus) |
| 94 | Indus Chorangi | `indus-chorangi` | unresolved | 2 | Marwat (coach), New Afridi (coach) |
| 95 | Jangal School | `jangal-school` | interpolated | 2 | Abdullah (coach), Z-18 (mini_bus) |
| 96 | Jummah Bazaar (Bhayani Center) Station | `jummah-bazaar-bhayani-center-station` | unresolved | 2 | Green Line (brt), Orange Line (brt) |
| 97 | Khaddi Stop | `khaddi-stop` | interpolated | 2 | R-2 (pink_bus), R-2 (red_bus) |
| 98 | Khoja Jamat Khana | `khoja-jamat-khana` | interpolated | 2 | G-3 (mini_bus), Z-18 (mini_bus) |
| 99 | Khudad Colony | `khudad-colony` | interpolated | 2 | G-7 (mini_bus), Marwat (coach) |
| 100 | KMC Cardio Hospital | `kmc-cardio-hospital` | interpolated | 2 | F-11 (mini_bus), G-11 (mini_bus) |
| 101 | Landhi 4 | `landhi-4` | rejected | 2 | SL (mini_bus), X-8 (mini_bus) |
| 102 | M9 Toll Plaza | `m9-toll-plaza` | interpolated | 2 | EV-4 (ev_bus), EV-5 (ev_bus) |
| 103 | Madras Chowk | `madras-chowk` | unresolved | 2 | G-19 (mini_bus), G-7 (mini_bus) |
| 104 | Malir Cantt | `malir-cantt` | rejected | 2 | 9-C (other), Shiraz (coach) |
| 105 | Masan Road | `masan-road` | interpolated | 2 | N-4 (mini_bus), X-8 (mini_bus) |
| 106 | Maymar Mor | `maymar-mor` | interpolated | 2 | R-14 (red_bus), Super Hasanzai (coach) |
| 107 | Murtaza Chorangi | `murtaza-chorangi` | interpolated | 2 | Marwat (coach), New Afridi (coach) |
| 108 | Musa Colony | `musa-colony` | suspect-outlier (9.13km medNbr) | 2 | 7-C (other), G-11 (mini_bus) |
| 109 | Muzafarabad Colony | `muzafarabad-colony` | unresolved | 2 | D-7 (mini_bus), Mashriq (coach) |
| 110 | Nadra Center Malir | `nadra-center-malir` | interpolated | 2 | R-9 (pink_bus), R-9 (red_bus) |
| 111 | Nagan Chorangi Station | `nagan-chorangi-station` | unresolved | 2 | Green Line (brt), Orange Line (brt) |
| 112 | Nayi Abadi | `nayi-abadi` | unresolved | 2 | Abdullah (coach), G-7 (mini_bus) |
| 113 | New Town Chowk | `new-town-chowk` | interpolated | 2 | 51 (Thatta) (other), 55 (other) |
| 114 | No.10 | `no-10` | interpolated | 2 | 7 Star (coach), Bilal (coach) |
| 115 | No.5 | `no-5` | interpolated | 2 | 7 Star (coach), Bilal (coach) |
| 116 | Pakistan Marine Academy Maripur | `pakistan-marine-academy-maripur` | unresolved | 2 | Marwat (coach), R-13 (red_bus) |
| 117 | Prince Aly Boys School | `prince-aly-boys-school` | interpolated | 2 | R-9 (pink_bus), R-9 (red_bus) |
| 118 | Punjab Adda | `punjab-adda` | unresolved | 2 | A-25 (mini_bus), D-7 (mini_bus) |
| 119 | Rahmania Mor | `rahmania-mor` | unresolved | 2 | W-18 (mini_bus), W-22 (mini_bus) |
| 120 | Ranchor Lane | `ranchor-lane` | interpolated | 2 | AL-Qadri (coach), Z-18 (mini_bus) |
| 121 | Rubi Mor | `rubi-mor` | unresolved | 2 | 20 (other), G-17 (mini_bus) |
| 122 | Salah Uddin Ayubi Road | `salah-uddin-ayubi-road` | interpolated | 2 | R-9 (pink_bus), R-9 (red_bus) |
| 123 | Shahrah-e-Firdosi | `shahrah-e-firdosi` | interpolated | 2 | N-4 (mini_bus), X-8 (mini_bus) |
| 124 | Tank Chowk | `tank-chowk` | interpolated | 2 | EV-1 (ev_bus), EV-2 (ev_bus) |
| 125 | Truck Adda Maripur | `truck-adda-maripur` | unresolved | 2 | Marwat (coach), R-13 (red_bus) |
| 126 | W9 Stop | `w9-stop` | unresolved | 2 | W-18 (mini_bus), W-22 (mini_bus) |
| 127 | 1 | `1` | interpolated | 1 | F-11 (mini_bus) |
| 128 | 10 | `10` | interpolated | 1 | G-17 (mini_bus) |
| 129 | 2 Minute Chorangi Station | `2-minute-chorangi-station` | unresolved | 1 | Green Line (brt) |
| 130 | 3 | `3` | interpolated | 1 | F-11 (mini_bus) |
| 131 | 5 | `5-2` | interpolated | 1 | F-11 (mini_bus) |
| 132 | 5 Number | `5-number` | needsManual | 1 | W-25 (mini_bus) |
| 133 | 5 Number Stop | `5-number-stop` | needsManual | 1 | W-11 (mini_bus) |
| 134 | 500 Quarters | `500-quarters` | unresolved | 1 | Shiraz (coach) |
| 135 | 5½ | `5` | interpolated | 1 | F-11 (mini_bus) |
| 136 | 89 Chowrangi | `89-chowrangi` | missing | 1 | R-12 (red_bus) |
| 137 | Abdullah Chowk Station | `abdullah-chowk-station` | unresolved | 1 | Green Line (brt) |
| 138 | Abdullah College Station | `abdullah-college-station` | unresolved | 1 | Orange Line (brt) |
| 139 | Abdullah Gabol Goth | `abdullah-gabol-goth` | unresolved | 1 | A-25 (mini_bus) |
| 140 | Abul-Hasan Asfahani Road | `abul-hasan-asfahani-road` | interpolated | 1 | G-17 (mini_bus) |
| 141 | Al Noor Mor | `al-noor-mor` | unresolved | 1 | W-11 (mini_bus) |
| 142 | Aladeen Park | `aladeen-park` | interpolated | 1 | W-18 (mini_bus) |
| 143 | Annu Bhai Park Station | `annu-bhai-park-station` | unresolved | 1 | Green Line (brt) |
| 144 | Bacha Khan Chowk | `bacha-khan-chowk` | interpolated | 1 | G-17 (mini_bus) |
| 145 | Bacha Party | `bacha-party` | interpolated | 1 | 9-C (other) |
| 146 | Bahria Complex (1,2,3) | `bahria-complex-1-2-3` | interpolated | 1 | Gulistan (coach) |
| 147 | Bakra Piri | `bakra-piri` | rejected | 1 | 55 (other) |
| 148 | Baldia | `baldia` | unresolved | 1 | R-8 (red_bus) |
| 149 | Baldia Bridge | `baldia-bridge` | interpolated | 1 | New Afridi (coach) |
| 150 | Baldia Town Sector 9-E | `baldia-town-sector-9-e` | unresolved | 1 | 20 (other) |
| 151 | Bhens Colony 5,6,9 | `bhens-colony-5-6-9` | unresolved | 1 | 16 (mini_bus) |
| 152 | Bhitayabad | `bhitayabad` | unresolved | 1 | Gulistan (coach) |
| 153 | BMDF Colony | `bmdf-colony` | unresolved | 1 | Bilal (coach) |
| 154 | Bufferzone Gulzar-e-Madina Masjid | `bufferzone-gulzar-e-madina-masjid` | unresolved | 1 | 7-C (other) |
| 155 | Cantt Bazar | `cantt-bazar` | missing | 1 | EV-1 (ev_bus) |
| 156 | Chaawal Godam | `chaawal-godam` | interpolated | 1 | Ilyas (coach) |
| 157 | Chakiwarah | `chakiwarah` | interpolated | 1 | 7-C (other) |
| 158 | Chokandi Qabristan | `chokandi-qabristan` | interpolated | 1 | 51 (Thatta) (other) |
| 159 | Clifton Ziauddin Hospital | `clifton-ziauddin-hospital` | unresolved | 1 | 9-C (other) |
| 160 | Coast Guard | `coast-guard` | rejected | 1 | Imran (coach) |
| 161 | College Mor | `college-mor` | unresolved | 1 | D-11 (mini_bus) |
| 162 | Daba Mor | `daba-mor` | interpolated | 1 | W-25 (mini_bus) |
| 163 | Dehli Colony | `dehli-colony` | rejected | 1 | X-10 (mini_bus) |
| 164 | Dolmen Mall Clifton | `dolmen-mall-clifton` | unresolved | 1 | EV-1 (ev_bus) |
| 165 | Double Road Korangi 2½ | `double-road-korangi-2` | unresolved | 1 | W-22 (mini_bus) |
| 166 | Eid Gah Mor | `eid-gah-mor` | unresolved | 1 | G-27 (mini_bus) |
| 167 | Enquiry Office Station | `enquiry-office-station` | unresolved | 1 | Green Line (brt) |
| 168 | Faisal Chowk | `faisal-chowk` | interpolated | 1 | W-55 (mini_bus) |
| 169 | Fine House | `fine-house` | interpolated | 1 | 9-C (other) |
| 170 | Gabol Town | `gabol-town` | interpolated | 1 | W-25 (mini_bus) |
| 171 | Ghaghar Phatak | `ghaghar-phatak` | interpolated | 1 | 51 (Thatta) (other) |
| 172 | Gold Mark Shipping Mall | `gold-mark-shipping-mall` | interpolated | 1 | New Afridi (coach) |
| 173 | Golimar Chorangi | `golimar-chorangi` | interpolated | 1 | Khan (coach) |
| 174 | Habib Bank Chorangi | `habib-bank-chorangi` | interpolated | 1 | New Afridi (coach) |
| 175 | Habib Chorangi | `habib-chorangi` | interpolated | 1 | D-1 (mini_bus) |
| 176 | Habib/Fine House | `habib-fine-house` | interpolated | 1 | Marwat (coach) |
| 177 | Hawksbay Beach | `hawksbay-beach` | unresolved | 1 | Marwat (coach) |
| 178 | Jama Cloth Plaza | `jama-cloth-plaza` | interpolated | 1 | G-7 (mini_bus) |
| 179 | Jamat Khana | `jamat-khana` | rejected | 1 | AL-Qadri (coach) |
| 180 | Jamia Masjid Al Falahiya Sector 10 | `jamia-masjid-al-falahiya-sector-10` | interpolated | 1 | W-22 (mini_bus) |
| 181 | Jamia Mehmoodia Orangi | `jamia-mehmoodia-orangi` | unresolved | 1 | G-27 (mini_bus) |
| 182 | Jinnah University Station | `jinnah-university-station` | unresolved | 1 | Orange Line (brt) |
| 183 | Jutt Land | `jutt-land` | interpolated | 1 | R-12 (red_bus) |
| 184 | Jutt Lane | `jutt-lane` | interpolated | 1 | 16 (mini_bus) |
| 185 | Kamran Chorangi | `kamran-chorangi` | interpolated | 1 | EV-3 (ev_bus) |
| 186 | Karimi Chorangi Station | `karimi-chorangi-station` | unresolved | 1 | Green Line (brt) |
| 187 | Karsaz Mor | `karsaz-mor` | interpolated | 1 | Marwat (coach) |
| 188 | Kathore | `kathore` | missing | 1 | EV-5 (ev_bus) |
| 189 | Kawari Colony | `kawari-colony` | unresolved | 1 | G-19 (mini_bus) |
| 190 | KDA Flats Station | `kda-flats-station` | unresolved | 1 | Green Line (brt) |
| 191 | Khaibar Chowk | `khaibar-chowk` | unresolved | 1 | D-11 (mini_bus) |
| 192 | Khaibarabad | `khaibarabad` | unresolved | 1 | W-55 (mini_bus) |
| 193 | Khameso Goth | `khameso-goth` | unresolved | 1 | W-25 (mini_bus) |
| 194 | Khyber Gate | `khyber-gate` | interpolated | 1 | New Afridi (coach) |
| 195 | Korangi 1 | `korangi-1` | interpolated | 1 | Ilyas (coach) |
| 196 | Korangi 2½,3,4,5,6 | `korangi-2-3-4-5-6` | interpolated | 1 | Abdullah (coach) |
| 197 | Korangi 5, 4, 3, 2½, 2, 1 | `korangi-5-4-3-2-2-1` | interpolated | 1 | R-2 (red_bus) |
| 198 | Korangi No.6 | `korangi-no-6` | interpolated | 1 | F-11 (mini_bus) |
| 199 | Labour Camp | `labour-camp` | interpolated | 1 | D-7 (mini_bus) |
| 200 | Landhi Majeed Colony 2 | `landhi-majeed-colony-2` | unresolved | 1 | D-7 (mini_bus) |
| 201 | Landhi Road | `landhi-road` | rejected | 1 | R-12 (red_bus) |
| 202 | Lasbela Chowk Station | `lasbela-chowk-station` | unresolved | 1 | Green Line (brt) |
| 203 | Lashari Village | `lashari-village` | interpolated | 1 | 51 (Thatta) (other) |
| 204 | Liaqatabad 4,10 | `liaqatabad-4-10` | interpolated | 1 | W-22 (mini_bus) |
| 205 | Malir Cantt Check Post 5 | `malir-cantt-check-post-5` | unresolved | 1 | EV-3 (ev_bus) |
| 206 | Malir Cantt Gate 5 | `malir-cantt-gate-5` | interpolated | 1 | EV-2 (ev_bus) |
| 207 | Malir Cantt Gate 6 | `malir-cantt-gate-6` | interpolated | 1 | EV-2 (ev_bus) |
| 208 | Malir High Court | `malir-high-court` | interpolated | 1 | 51 (Thatta) (other) |
| 209 | Malir Nadi | `malir-nadi` | interpolated | 1 | Marwat (coach) |
| 210 | Manghopir | `manghopir` | unresolved | 1 | G-19 (mini_bus) |
| 211 | Marora Goth | `marora-goth` | unresolved | 1 | G-3 (mini_bus) |
| 212 | Mauripur Graks | `mauripur-graks` | unresolved | 1 | Shiraz (coach) |
| 213 | Mauripur Road | `mauripur-road` | rejected | 1 | X-8 (mini_bus) |
| 214 | Mauripur Village | `mauripur-village` | unresolved | 1 | Shiraz (coach) |
| 215 | Maymar Complex | `maymar-complex` | unresolved | 1 | 4-L (other) |
| 216 | Memon Masjid | `memon-masjid` | rejected | 1 | W-11 (mini_bus) |
| 217 | Meranaka | `meranaka` | interpolated | 1 | 7-C (other) |
| 218 | Mianwali Colony | `mianwali-colony` | interpolated | 1 | F-11 (mini_bus) |
| 219 | Mills Area | `mills-area` | interpolated | 1 | D-11 (mini_bus) |
| 220 | Miran Nakka | `miran-nakka` | unresolved | 1 | R-11 (red_bus) |
| 221 | Moach Goth | `moach-goth` | missing | 1 | R-8 (red_bus) |
| 222 | Model Colony Mor | `model-colony-mor` | interpolated | 1 | EV-1 (ev_bus) |
| 223 | Model Colony Pathak | `model-colony-pathak` | missing | 1 | DD01 (double_decker) |
| 224 | Model Mor | `model-mor` | interpolated | 1 | EV-2 (ev_bus) |
| 225 | Model Village | `model-village` | interpolated | 1 | 51 (Thatta) (other) |
| 226 | Mohta Palace | `mohta-palace` | interpolated | 1 | 20 (other) |
| 227 | Muhajir Camp 7 | `muhajir-camp-7` | unresolved | 1 | A-25 (mini_bus) |
| 228 | Muhajir Camp 7,8 | `muhajir-camp-7-8` | interpolated | 1 | G-7 (mini_bus) |
| 229 | Muhajir Camp 8½ | `muhajir-camp-8` | unresolved | 1 | G-3 (mini_bus) |
| 230 | Musharaf Colony | `musharaf-colony` | unresolved | 1 | Shiraz (coach) |
| 231 | Mwach Mor | `mwach-mor` | interpolated | 1 | Z-18 (mini_bus) |
| 232 | Naddi Kinara | `naddi-kinara` | unresolved | 1 | R-12 (red_bus) |
| 233 | National Medical Center | `national-medical-center` | interpolated | 1 | R-12 (red_bus) |
| 234 | Native Jetty | `native-jetty` | interpolated | 1 | W-11 (mini_bus) |
| 235 | Nayi Abadi 8,9 | `nayi-abadi-8-9` | unresolved | 1 | D-11 (mini_bus) |
| 236 | Nazimabad No.1 Station | `nazimabad-no-1-station` | unresolved | 1 | Green Line (brt) |
| 237 | Nazimabad Petrol Pump | `nazimabad-petrol-pump` | interpolated | 1 | Khan (coach) |
| 238 | New Karachi Allah Wali Chorangi | `new-karachi-allah-wali-chorangi` | unresolved | 1 | W-11 (mini_bus) |
| 239 | New Saeedabad | `new-saeedabad` | unresolved | 1 | G-11 (mini_bus) |
| 240 | Nishan-e-Haider Chorangi Station | `nishan-e-haider-chorangi-station` | unresolved | 1 | Orange Line (brt) |
| 241 | No.3 | `no-3` | needsManual | 1 | 20 (other) |
| 242 | Noori Chowk | `noori-chowk` | unresolved | 1 | Z-18 (mini_bus) |
| 243 | Orangi 10,5 | `orangi-10-5` | interpolated | 1 | Z-2 (mini_bus) |
| 244 | Orangi 5,12,13,14 | `orangi-5-12-13-14` | interpolated | 1 | MashAllah (coach) |
| 245 | Orangi Town Headquarter Terminal | `orangi-town-headquarter-terminal` | unresolved | 1 | Orange Line (brt) |
| 246 | Orangi Zahoor Chowk 11½ | `orangi-zahoor-chowk-11` | unresolved | 1 | 7 Star (coach) |
| 247 | Pakhtunabad | `pakhtunabad` | unresolved | 1 | F-11 (mini_bus) |
| 248 | Pan Mandi | `pan-mandi` | interpolated | 1 | H (mini_bus) |
| 249 | Pareshan Chowk | `pareshan-chowk` | unresolved | 1 | G-17 (mini_bus) |
| 250 | Patel Para (Guru Mandir) Station | `patel-para-guru-mandir-station` | unresolved | 1 | Green Line (brt) |
| 251 | People Secretariat Chorangi | `people-secretariat-chorangi` | interpolated | 1 | EV-3 (ev_bus) |
| 252 | Petrol Pump Chorangi | `petrol-pump-chorangi` | interpolated | 1 | Bilal (coach) |
| 253 | Philips | `philips` | unresolved | 1 | G-11 (mini_bus) |
| 254 | Pir Sarhindi Village | `pir-sarhindi-village` | interpolated | 1 | 51 (Thatta) (other) |
| 255 | Piyala Hotel | `piyala-hotel` | rejected | 1 | F-11 (mini_bus) |
| 256 | Police Station | `police-station` | needsManual | 1 | 20 (other) |
| 257 | Police Training School | `police-training-school` | unresolved | 1 | 20 (other) |
| 258 | Poly Technic | `poly-technic` | unresolved | 1 | G-11 (mini_bus) |
| 259 | Power House Chorangi Station | `power-house-chorangi-station` | unresolved | 1 | Green Line (brt) |
| 260 | Purana Haji Camp | `purana-haji-camp` | interpolated | 1 | Z-18 (mini_bus) |
| 261 | Qabail Chowk | `qabail-chowk` | unresolved | 1 | W-25 (mini_bus) |
| 262 | Race Course Road | `race-course-road` | interpolated | 1 | Masood (coach) |
| 263 | Reegal | `reegal` | interpolated | 1 | G-3 (mini_bus) |
| 264 | Road 2400 (Aisha Complex) Station | `road-2400-aisha-complex-station` | unresolved | 1 | Green Line (brt) |
| 265 | Road 4200 (Saleem Centre) Station | `road-4200-saleem-centre-station` | unresolved | 1 | Green Line (brt) |
| 266 | Roobi Cinema | `roobi-cinema` | unresolved | 1 | A-25 (mini_bus) |
| 267 | Saadi Town | `saadi-town` | unresolved | 1 | 11-C (other) |
| 268 | Sachal Goth | `sachal-goth` | unresolved | 1 | G-3 (mini_bus) |
| 269 | Saeedabad 9,8 | `saeedabad-9-8` | unresolved | 1 | Abdullah (coach) |
| 270 | Saifi College | `saifi-college` | interpolated | 1 | 7-C (other) |
| 271 | Sanitary Market (Gulbahar) Station | `sanitary-market-gulbahar-station` | unresolved | 1 | Green Line (brt) |
| 272 | Saoodabad | `saoodabad` | interpolated | 1 | 7 Star (coach) |
| 273 | Saudabad Chorangi | `saudabad-chorangi` | interpolated | 1 | R-12 (red_bus) |
| 274 | Saudi Sifaratkhana | `saudi-sifaratkhana` | interpolated | 1 | N-4 (mini_bus) |
| 275 | Sector 8 | `sector-8` | rejected | 1 | 20 (other) |
| 276 | Seven Day Hospital | `seven-day-hospital` | interpolated | 1 | W-11 (mini_bus) |
| 277 | Shah Bhatai Colony | `shah-bhatai-colony` | unresolved | 1 | W-22 (mini_bus) |
| 278 | Sher Pao | `sher-pao` | interpolated | 1 | W-18 (mini_bus) |
| 279 | Sher Shah Chowk | `sher-shah-chowk` | interpolated | 1 | New Afridi (coach) |
| 280 | Shidi Village | `shidi-village` | interpolated | 1 | 51 (Thatta) (other) |
| 281 | Siemens Chorangi | `siemens-chorangi` | interpolated | 1 | New Afridi (coach) |
| 282 | Sindhi Goth | `sindhi-goth` | unresolved | 1 | D-1 (mini_bus) |
| 283 | Sindhi Hotel | `sindhi-hotel` | unresolved | 1 | W-25 (mini_bus) |
| 284 | Site Thana | `site-thana` | unresolved | 1 | A-25 (mini_bus) |
| 285 | Social Security Hospital | `social-security-hospital` | rejected | 1 | D-7 (mini_bus) |
| 286 | Sohrab Goth Chorangi | `sohrab-goth-chorangi` | interpolated | 1 | Masood (coach) |
| 287 | Submarine Chowk | `submarine-chowk` | interpolated | 1 | R-11 (red_bus) |
| 288 | Surjani Chorangi (4K) Station | `surjani-chorangi-4k-station` | unresolved | 1 | Green Line (brt) |
| 289 | Surjani KDA Chorangi | `surjani-kda-chorangi` | interpolated | 1 | Masood (coach) |
| 290 | Swat Colony 2 | `swat-colony-2` | unresolved | 1 | 20 (other) |
| 291 | Tanki | `tanki` | rejected | 1 | 7 Star (coach) |
| 292 | Tibet Center | `tibet-center` | interpolated | 1 | W-11 (mini_bus) |
| 293 | Toll Plaza | `toll-plaza` | interpolated | 1 | EV-2 (ev_bus) |
| 294 | Tori Chowk | `tori-chowk` | interpolated | 1 | W-25 (mini_bus) |
| 295 | Trauma Center | `trauma-center` | rejected | 1 | G-11 (mini_bus) |
| 296 | Truck Adda | `truck-adda` | unresolved | 1 | Shiraz (coach) |
| 297 | UP Mor Station | `up-mor-station` | unresolved | 1 | Green Line (brt) |

### Suspect Currently-Trusted Outliers (Included Above for Review)

- **Jinnah Hospital** (`jinnah-hospital`) — currently `medium` at `[24.8580615, 67.1203248]` ([Google Maps](https://www.google.com/maps?q=24.8580615,67.1203248)), median neighbour distance **8.09 km** across **9 routes**: Mashriq (kala-pul→saddar: 6.78+8.94km vs 2.48km); Muslim (regent-plaza→pidc: 8.09+9.72km vs 1.81km); Super Hasanzai (ftc→teen-talwar: 7.04+9.17km vs 3.16km); C-1 (regent-plaza→kala-pul: 8.09+6.78km vs 1.44km); H (regent-plaza→kala-pul: 8.09+6.78km vs 1.44km); N-5 (pidc→kala-pul: 9.72+6.78km vs 2.94km); SL (lucky-star→csd: 9.03+6.92km vs 2.37km); 11-C (kala-pul→saddar: 6.78+8.94km vs 2.48km)
- **Laal Kothi** (`laal-kothi`) — currently `route-consistent` at `[24.8621502, 67.0690638]` ([Google Maps](https://www.google.com/maps?q=24.8621502,67.0690638)), median neighbour distance **3.48 km** across **9 routes**: DD01 (paf-base-faisal→karsaz: 5.15+3.48km vs 1.89km); EV-1 (paf-base-faisal→karsaz: 5.15+3.48km vs 1.89km); D-1 (paf-base-faisal→karsaz: 5.15+3.48km vs 1.89km); D-11 (paf-base-faisal→karsaz: 5.15+3.48km vs 1.89km); R-1 (paf-base-faisal→karsaz: 5.15+3.48km vs 1.89km); R-9 (paf-base-faisal→karsaz: 5.15+3.48km vs 1.89km); R-1 (paf-base-faisal→karsaz: 5.15+3.48km vs 1.89km); R-9 (paf-base-faisal→karsaz: 5.15+3.48km vs 1.89km)
- **Musa Colony** (`musa-colony`) — currently `route-consistent` at `[24.8889569, 66.9864372]` ([Google Maps](https://www.google.com/maps?q=24.8889569,66.9864372)), median neighbour distance **9.13 km** across **2 routes**: G-11 (kda→karimabad: 10.48+7.77km vs 4.14km); 7-C (dental-college→karimabad: 11.06+7.77km vs 3.29km)

---

## 2. Routes With Detours, Backtracking, Self-Loops, Stops Far From Line, or Low Coverage

| Route | Slug | Dataset | Render | Trusted Stops | Path km (Ratio) | Backtracking | Loops | Stops > 500 m Off Line | Silently Pruned Trusted Stops | Unreliable Reasons |
|---|---|---|---|---:|---:|---:|---:|---|---|---|
| D-11 | `d-11` | extended | **DASHED (Unverified)** | 21/37 | 30.03 km (0.33x) | 18.05 km | — | brooks-chorangi (4.36 km), veta-chorangi (4.89 km), mansehra-colony (0.58 km), paf-base-faisal (0.81 km), laal-kothi (3.04 km, outlier), valika (0.63 km) | brooks-chorangi, veta-chorangi, paf-base-faisal, laal-kothi | backtracking:18.0km, stops-far-from-line:5, truncated-endpoint:4.36km, low-coord-coverage:21/37(maxGap=7) |
| 11-C | `11-c` | extended | **DASHED (Unverified)** | 18/22 | 15.93 km (0.65x) | 3.8 km | — | azam-basti (4.3 km), kala-pul (3.02 km), jinnah-hospital (6.69 km, outlier), saddar (1.12 km), 7th-day-hospital (0.68 km), sabzi-mandi (0.66 km), safari-park (0.72 km), samama (1.86 km) | azam-basti, kala-pul, jinnah-hospital, saddar, 7th-day-hospital, sabzi-mandi, safari-park, samama | backtracking:3.8km, stops-far-from-line:7, truncated-endpoint:4.3km |
| MashAllah | `mashallah` | extended | **DASHED (Unverified)** | 10/18 | 11.58 km (0.97x) | 7.82 km | — | tower (1.27 km), bolton-market (0.94 km), valika (4.12 km), banaras (6.75 km) | tower, bolton-market, valika, banaras | detour-legs:1, backtracking:7.8km, stops-far-from-line:4 |
| Muslim | `muslim` | extended | **DASHED (Unverified)** | 30/34 | 48.83 km (1.01x) | 3.21 km | — | pipri (1.39 km), shah-latif-town (0.76 km), jinnah-hospital (2.7 km, outlier), press-club (0.66 km), zainab-market (0.63 km) | pipri, shah-latif-town, jinnah-hospital, press-club | detour-legs:1, backtracking:3.2km, stops-far-from-line:4 |
| New Afridi | `new-afridi` | extended | **DASHED (Unverified)** | 16/31 | 44.61 km (0.99x) | 4.66 km | — | mansehra-colony (0.61 km), schon-circle (2.36 km), metroville (1.82 km), mominabad (1.42 km) | brooks-chorangi, schon-circle, metroville, mominabad | backtracking:4.7km, stops-far-from-line:4, low-coord-coverage:16/31(maxGap=5) |
| Z-18 | `z-18` | extended | **DASHED (Unverified)** | 14/28 | 29.89 km (0.98x) | 12.59 km | — | lee-market (0.79 km), valika (1.8 km), orangi-5 (1.13 km), orangi-11 (1.13 km) | lee-market, valika, orangi-5, orangi-11 | detour-legs:1, backtracking:12.6km, stops-far-from-line:4 |
| 51 (Thatta) | `51-thatta` | extended | **DASHED (Unverified)** | 18/32 | 38.49 km (0.49x) | 14.03 km | — | cod (1.04 km), garden (0.93 km) | cod, garden | backtracking:14.0km, low-coord-coverage:18/32(maxGap=5) |
| 7-C | `7-c` | extended | **DASHED (Unverified)** | 11/23 | 21.83 km (1.24x) | — | — | dental-college (1.72 km), musa-colony (1.91 km, outlier), lee-market (1.48 km) | dental-college, musa-colony, lee-market | stops-far-from-line:2, low-coord-coverage:11/23(maxGap=7) |
| A-25 | `a-25` | extended | **DASHED (Unverified)** | 6/23 | 7.41 km (1.54x) | — | — | nazimabad-2 (2.57 km), valika (6.68 km) | nazimabad-2, valika | stops-far-from-line:2, low-coord-coverage:6/23(maxGap=9) |
| A-3 | `a-3` | extended | **DASHED (Unverified)** | 16/26 | 26.71 km (0.93x) | 5.65 km | — | nazimabad-2 (1.6 km), ic (2.73 km), kharadar (1.2 km), tower (1.47 km) | nazimabad-2, ic, kharadar, tower | backtracking:5.7km, stops-far-from-line:4 |
| F-11 | `f-11` | extended | **DASHED (Unverified)** | 23/39 | 49.1 km (1.14x) | 0.89 km | — | nursery (2.51 km), urdu-college (2.32 km), nipa-chorangi (3.08 km), lucky-one-mall (1.96 km), gulberg (0.63 km) | nursery, urdu-college, nipa-chorangi, lucky-one-mall | stops-far-from-line:5, low-coord-coverage:23/39(maxGap=5) |
| G-11 | `g-11` | extended | **DASHED (Unverified)** | 14/30 | 21.33 km (1.04x) | 1.25 km | — | badar-chowk (2.2 km), orangi-4-5 (2.15 km), banaras (2.37 km), board-office (1.94 km), kda (3.31 km), musa-colony (2.24 km, outlier), fazal-mill (0.55 km), safari-park (0.72 km), pehlwan-goth (2.97 km) | badar-chowk, orangi-4-5, banaras, kda, musa-colony, safari-park, pehlwan-goth | stops-far-from-line:8, low-coord-coverage:14/30(maxGap=6) |
| G-19 | `g-19` | extended | **DASHED (Unverified)** | 11/27 | 23.12 km (1.12x) | — | — | banaras (1.16 km), valika (2.41 km), khamosh-colony (2.63 km), urdu-college (1.96 km), nipa-chorangi (2.26 km) | banaras, valika, khamosh-colony, urdu-college, nipa-chorangi | stops-far-from-line:5, low-coord-coverage:11/27(maxGap=4) |
| G-27 | `g-27` | extended | **DASHED (Unverified)** | 15/25 | 14.59 km (0.55x) | 11.51 km | — | continental-bakery (1.49 km), safari-park (0.52 km), nipa-chorangi (1.69 km), bufferzone (1.44 km), landi-kotal (0.54 km), kda (1.27 km), board-office (2.54 km) | continental-bakery, nipa-chorangi, bufferzone, kda, board-office | backtracking:11.5km, stops-far-from-line:7 |
| Marwat | `marwat` | extended | **DASHED (Unverified)** | 38/55 | 55.88 km (0.97x) | 4.31 km | — | tower (1.27 km), paper-market (0.58 km), bolton-market (0.94 km), nursery (0.64 km), baloch-colony-pull (0.58 km), quaidabad (2.46 km), dawood-chorangi (2.48 km), future-colony (1.88 km) | tower, bolton-market, quaidabad, dawood-chorangi, future-colony, brooks-chorangi | backtracking:4.3km, stops-far-from-line:8 |
| Shiraz | `shiraz` | extended | **DASHED (Unverified)** | 21/31 | 25.46 km (0.78x) | 5.75 km | — | ned-university (0.56 km), safari-park (0.65 km), ic (0.73 km) | safari-park, ic | backtracking:5.8km, low-coord-coverage:21/31(maxGap=5) |
| Super Hasanzai | `super-hasanzai` | extended | **DASHED (Unverified)** | 15/22 | 29.82 km (0.88x) | 6.69 km | — | hasan-square (3.14 km), old-sabzi-mandi (3.82 km), tariq-road (1.02 km), shahrah-e-qaideen (1.01 km), jinnah-hospital (2.7 km, outlier) | hasan-square, old-sabzi-mandi, tariq-road, shahrah-e-qaideen, jinnah-hospital | backtracking:6.7km, stops-far-from-line:4 |
| W-22 | `w-22` | extended | **DASHED (Unverified)** | 15/31 | 32.09 km (1.12x) | 1.69 km | — | anda-mor (3.9 km), qalandria-chowk (3.23 km), kati-pahari (0.81 km), pahar-ganj (0.56 km), board-office (0.52 km), nazimabad-7 (0.97 km), askari-park (1.15 km), khalid-bin-waleed-road (2.09 km), nursery (0.67 km) | anda-mor, qalandria-chowk, kati-pahari, board-office, nazimabad-7, askari-park, khalid-bin-waleed-road, nursery | stops-far-from-line:9, low-coord-coverage:15/31(maxGap=5) |
| W-25 | `w-25` | extended | **DASHED (Unverified)** | 12/25 | 20.59 km (0.99x) | 3.9 km | — | nagan-chorangi (0.64 km), hyderi (1.1 km), board-office (1.65 km), nishan-e-haider (1.3 km) | hyderi, board-office | backtracking:3.9km, stops-far-from-line:4 |
| W-55 | `w-55` | extended | **DASHED (Unverified)** | 18/23 | 24.92 km (0.79x) | 7.35 km | — | qasba-mor (0.95 km), banaras (0.83 km), board-office (1.56 km), hyderi (0.83 km), 2-minute (1.47 km), surjani-kda (3.58 km), khuda-ki-basti (5.05 km) | qasba-mor, banaras, board-office, hyderi, power-house, 2-minute, surjani-kda, khuda-ki-basti | backtracking:7.3km, stops-far-from-line:7 |
| X-8 | `x-8` | extended | **DASHED (Unverified)** | 17/35 | 45.24 km (0.88x) | 6.95 km | — | keamari (3.07 km), shireen-jinnah-colony (2.53 km), khayaban-e-shamsheer (0.61 km), darul-uloom (3.86 km), 36-b (4.87 km) | keamari, shireen-jinnah-colony, darul-uloom, 36-b | backtracking:7.0km, stops-far-from-line:5 |
| 20 | `20` | extended | **DASHED (Unverified)** | 8/25 | 12.28 km (1.32x) | — | — | valika (4.61 km) | valika | low-coord-coverage:8/25(maxGap=10) |
| Abdullah | `abdullah` | extended | **DASHED (Unverified)** | 21/34 | 42.56 km (1.07x) | 1.77 km | — | machar-colony (0.52 km), ic (1.9 km), korangi-crossing (1.78 km) | ic, korangi-crossing | stops-far-from-line:3 |
| Bilal | `bilal` | extended | **DASHED (Unverified)** | 15/30 | 37.72 km (1.14x) | — | — | orangi-10 (1.13 km), nazimabad-2 (0.6 km), hasan-square (0.98 km), tariq-road (1.38 km), hill-park (0.53 km) | orangi-10, hasan-square | stops-far-from-line:5 |
| EV-5 | `ev-5` | core | **DASHED (Unverified)** | 4/9 | 41.15 km (1.08x) | — | — | dha-city (2.8 km) | — | truncated-endpoint:2.8km |
| G-17 | `g-17` | extended | **DASHED (Unverified)** | 12/22 | 24.13 km (1.21x) | — | — | faqeer-colony (2.41 km), safari-park (0.76 km), karachi-university (1.08 km) | faqeer-colony, board-office, safari-park, karachi-university | stops-far-from-line:3 |
| Gulistan | `gulistan` | extended | **DASHED (Unverified)** | 20/28 | 31.34 km (1.21x) | — | — | johar-mor (1.5 km), askari-park (1.13 km), sea-view (1.56 km) | johar-mor, askari-park, sea-view | stops-far-from-line:3 |
| Khan | `khan` | extended | **DASHED (Unverified)** | 23/29 | 31.93 km (1.11x) | — | — | board-office (0.52 km), nazimabad-1 (1.88 km), lasbela (0.85 km), boat-basin (0.75 km) | 5-star-chorangi, nazimabad-1, lasbela, boat-basin | stops-far-from-line:4 |
| Mashriq | `mashriq` | extended | **DASHED (Unverified)** | 14/24 | 34.19 km (1.17x) | — | — | jinnah-hospital (2.12 km, outlier), valika (1.26 km), faqeer-colony (1.71 km) | jinnah-hospital, valika, faqeer-colony | stops-far-from-line:2 |
| N-4 | `n-4` | extended | **DASHED (Unverified)** | 20/29 | 40.52 km (1.22x) | 0.81 km | — | faqeer-colony (2.71 km), mominabad (1.03 km), metroville (0.52 km), gulbai (2.2 km), keamari (0.62 km), khayaban-e-shamsheer (1.47 km), korangi-crossing (2.14 km), nasir-colony (3.08 km) | faqeer-colony, mominabad, gulbai, khayaban-e-shamsheer, korangi-crossing, nasir-colony | stops-far-from-line:8 |
| N-5 | `n-5` | extended | **DASHED (Unverified)** | 13/23 | 35.16 km (1.1x) | — | — | valika (2.41 km), gulbai (5.24 km), tower (3.37 km), pidc (0.92 km), jinnah-hospital (2.09 km, outlier) | valika, gulbai, tower, pidc, jinnah-hospital | stops-far-from-line:4 |
| Orange Line | `orange-line` | core | **DASHED (Unverified)** | 1/10 | 12.79 km (1x) | — | 7 | — | — | self-loops:7 |
| R-11 | `r-11` | core | **DASHED (Unverified)** | 12/16 | 18.88 km (0.92x) | 2.31 km | — | shireen-jinnah-colony (1.09 km) | — | backtracking:2.3km |
| W-11 | `w-11` | extended | **DASHED (Unverified)** | 15/29 | 22.69 km (1.18x) | — | — | — | — | low-coord-coverage:15/29(maxGap=6) |
| X-10 | `x-10` | extended | **DASHED (Unverified)** | 9/20 | 22.03 km (1.18x) | — | — | nazimabad-2 (2.16 km), teen-hatti (1.13 km) | nazimabad-2, teen-hatti | stops-far-from-line:2 |
| Z-2 | `z-2` | extended | **DASHED (Unverified)** | 10/15 | 22.77 km (1.4x) | — | — | fareed-colony (1.38 km), banaras (3.18 km), jubilee (0.96 km), punjab-colony (1.76 km), khayaban-e-ghalib (4.53 km) | fareed-colony, banaras, jubilee, punjab-colony, khayaban-e-ghalib | stops-far-from-line:5 |
| 16 | `16` | extended | SOLID | 13/18 | 21.17 km (0.94x) | 1.39 km | — | nursery (0.64 km), baloch-colony-pull (0.58 km) | — | — |
| 4-L | `4-l` | extended | SOLID | 13/15 | 15.82 km (0.88x) | 1.2 km | — | saddar (0.8 km) | saddar | — |
| 55 | `55` | extended | SOLID | 13/17 | 29.36 km (1.05x) | — | — | cod (1.04 km), garden (0.93 km) | cod, garden | — |
| 7 Star | `7-star` | extended | SOLID | 13/23 | 27.97 km (1.05x) | 1.39 km | — | nazimabad-2 (0.6 km), karsaz (2.04 km) | karsaz | — |
| 9-C | `9-c` | extended | SOLID | 14/23 | 23.75 km (1.21x) | — | — | jinnah-hospital (2.7 km, outlier) | jinnah-hospital | — |
| AL-Qadri | `al-qadri` | extended | SOLID | 12/17 | 48.47 km (1.19x) | — | — | national-cement (1.03 km) | national-cement | — |
| C-1 | `c-1` | extended | SOLID | 10/13 | 12.93 km (1.06x) | — | — | jinnah-hospital (1.72 km, outlier) | jinnah-hospital | — |
| D-1 | `d-1` | extended | SOLID | 21/31 | 44.21 km (1.02x) | 1.26 km | — | steel-town (1.06 km), paf-base-faisal (0.81 km), laal-kothi (3.04 km, outlier), frontier-colony (0.89 km) | steel-town, paf-base-faisal, laal-kothi, frontier-colony | — |
| D-7 | `d-7` | extended | SOLID | 15/24 | 23.81 km (1.09x) | 1.26 km | — | dawood-chorangi (0.7 km) | dawood-chorangi | — |
| DD01 | `dd01` | core | SOLID | 15/18 | 23.28 km (1.07x) | — | — | paf-base-faisal (0.81 km), nursery (0.67 km) | — | — |
| EV-1 | `ev-1` | core | SOLID | 13/22 | 37.73 km (0.97x) | 1.75 km | — | paf-base-faisal (0.81 km), nursery (0.67 km) | — | — |
| EV-3 | `ev-3` | core | SOLID | 12/20 | 23.4 km (1.08x) | — | — | dalmia-road (0.78 km), pib-colony (0.72 km) | — | — |
| G-3 | `g-3` | extended | SOLID | 20/30 | 26.75 km (0.99x) | 1.59 km | — | safari-park (0.65 km) | safari-park | — |
| G-7 | `g-7` | extended | SOLID | 15/24 | 33.53 km (1.18x) | 0.73 km | — | machar-colony (0.92 km), tower (1.66 km), safari-park (0.72 km) | machar-colony, tower, safari-park | — |
| H | `h` | extended | SOLID | 17/19 | 16.21 km (1.06x) | — | — | lucky-star (0.66 km), jinnah-hospital (4.54 km, outlier), korangi-creek (1.09 km) | lucky-star, jinnah-hospital, korangi-creek | — |
| Ilyas | `ilyas` | extended | SOLID | 13/21 | 28.52 km (1.06x) | — | — | cantt-post-office (0.57 km) | — | — |
| Imran | `imran` | extended | SOLID | 9/15 | 21.66 km (1.13x) | — | — | boat-basin (2.45 km) | boat-basin | — |
| Masood | `masood` | extended | SOLID | 13/21 | 44.7 km (1.17x) | 1.63 km | — | malir-halt (1.15 km), ned-university (0.56 km) | malir-halt | — |
| R-1 | `pink-r1` | core | SOLID | 24/27 | 28.78 km (1x) | — | — | paf-base-faisal (0.81 km), nursery (0.67 km) | — | — |
| R-1 | `r-1` | core | SOLID | 23/25 | 28.78 km (1.03x) | — | — | paf-base-faisal (0.81 km), nursery (0.67 km) | — | — |
| R-10 | `pink-r10` | core | SOLID | 14/19 | 28.37 km (1.26x) | 1.14 km | — | — | — | — |
| R-10 | `r-10` | core | SOLID | 14/19 | 28.37 km (1.26x) | 1.14 km | — | — | — | — |
| R-12 | `r-12` | core | SOLID | 17/26 | 34.06 km (1.03x) | — | — | lines-area (0.63 km), lucky-star-saddar (0.62 km) | — | — |
| R-13 | `r-13` | core | SOLID | 6/9 | 18.45 km (1.08x) | — | — | hawksbay (1.32 km) | — | — |
| R-14 | `r-14` | core | SOLID | 12/15 | 26.89 km (1.14x) | — | — | al-asif-square (0.76 km), sohrab-goth (0.78 km) | — | — |
| R-2 | `pink-r2` | core | SOLID | 9/15 | 30.34 km (1.29x) | — | — | sohrab-goth (0.78 km), cod (0.87 km) | — | — |
| R-2 | `r-2` | core | SOLID | 9/16 | 30.34 km (1.29x) | — | — | sohrab-goth (0.78 km), cod (0.87 km) | — | — |
| R-3 | `pink-r3` | core | SOLID | 17/22 | 34.15 km (1.09x) | — | — | nursery (0.67 km) | — | — |
| R-3 | `r-3` | core | SOLID | 19/24 | 34.15 km (1.07x) | — | — | nursery (0.67 km) | — | — |
| R-4 | `r-4` | core | SOLID | 16/21 | 23.95 km (1.03x) | — | — | sohrab-goth (0.78 km), keamari (0.63 km) | — | — |
| R-9 | `pink-r9` | core | SOLID | 28/41 | 41.88 km (0.99x) | 0.6 km | — | shah-latif-town (0.78 km), paf-base-faisal (0.8 km), nursery (0.67 km) | — | — |
| R-9 | `r-9` | core | SOLID | 26/38 | 41.88 km (1.02x) | — | — | paf-base-faisal (0.8 km), nursery (0.67 km) | — | — |
| SL | `sl` | extended | SOLID | 11/16 | 18.85 km (1.15x) | — | — | jinnah-hospital (2.17 km, outlier), korangi-crossing (1.93 km), nasir-jump (0.61 km) | jinnah-hospital, korangi-crossing | — |
| W-18 | `w-18` | extended | SOLID | 15/24 | 45.06 km (1.12x) | 1.39 km | — | sohrab-goth (0.78 km), lalabad (1.55 km) | sohrab-goth, lalabad | — |
| X-23 | `x-23` | extended | SOLID (Confirmed KML) | 16/23 | 32.19 km (1.01x) | 3.48 km | — | fareed-colony (1.06 km), faqeer-colony (2.28 km), orangi-10 (1.14 km), mominabad (1.41 km), frontier (0.84 km), site-area (1.92 km), valika (2.43 km), tariq-road (1.37 km), mehmoodabad (1.39 km) | — | — |

### Clean Reliable Routes (Drawn Solid)

`Green Line` (green-line), `7 Star` (7-star), `AL-Qadri` (al-qadri), `Ilyas` (ilyas), `Imran` (imran), `Masood` (masood), `Rind` (rind), `DD01` (dd01), `EV-1` (ev-1), `EV-2` (ev-2), `EV-3` (ev-3), `EV-4` (ev-4), `16` (16), `C-1` (c-1), `D-1` (d-1), `D-7` (d-7), `G-3` (g-3), `G-7` (g-7), `H` (h), `SL` (sl), `W-18` (w-18), `X-23` (x-23, confirmed KML), `4-L` (4-l), `4-Q` (4-q), `55` (55), `9-C` (9-c), `R-1` (pink-r1), `R-10` (pink-r10), `R-2` (pink-r2), `R-3` (pink-r3), `R-9` (pink-r9), `R-1` (r-1), `R-10` (r-10), `R-12` (r-12), `R-13` (r-13), `R-14` (r-14), `R-2` (r-2), `R-3` (r-3), `R-4` (r-4), `R-8` (r-8), `R-9` (r-9)
