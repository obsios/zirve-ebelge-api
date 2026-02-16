# Zirve E-Belge API Dokumantasyonu

Bu dokumantasyon, Zirve E-Belge sistemini sifirdan kurmak isteyen bir gelistirici icin hazirlanmistir. Kayit olma, giris yapma, token alma, fatura sorgulama, fatura XML icerigi cekme ve aylik ozet alma islemlerinin tamamini kapsar. Her adim, gerekli URL'ler, parametreler, header bilgileri, ornek istek ve yanit verisiyle birlikte aciklanmaktadir.

---

## ICERIK

1. Genel Bilgiler
2. Kayit Olma (Register)
3. Giris Yapma (Login) - 3 Adimli OAuth2 Akisi
4. Token Yenileme (Refresh Token)
5. E-Belge Oturumu Acma (Fatura Auth)
6. Belge Sorgulama (Fatura Listeleme)
   - 6.1 Gelen E-Arsiv Fatura (InvoiceWay=2, DocumentType=1)
   - 6.2 Giden E-Arsiv Fatura (InvoiceWay=1, DocumentType=1)
   - 6.3 Gelen E-Serbest Meslek Makbuzu / SMM (InvoiceWay=2, DocumentType=3)
   - 6.4 Giden E-Serbest Meslek Makbuzu / SMM (InvoiceWay=1, DocumentType=3)
   - 6.5 Gelen E-Mustahsil Makbuzu (InvoiceWay=2, DocumentType=2)
   - 6.6 Giden E-Mustahsil Makbuzu (InvoiceWay=1, DocumentType=2)
7. Belge Icerigi Alma (XML / PDF)
8. Internet Vergi Dairesi Dogrulamasi (Incoming)
9. Aylik Fatura Ozeti
10. Hata Yanitlari
11. Onemli Notlar

---

## 1. GENEL BILGILER

### Sunucu Adresleri (Base URL'ler)

| Islem                      | Base URL                                                |
|----------------------------|---------------------------------------------------------|
| Kayit (Register)           | `https://idmregister.zirveyazilim.net`                  |
| Giris (Login/Token)        | `https://onlinekullanici.zirveyazilim.net`              |
| E-Belge Islemleri          | `https://ebelgeurl.zirveyazilim.net`                    |
| Aylik Ozet (FS Service)    | `https://einvoiceservice-fs.zirveyazilim.net`           |

### Ortak Header Bilgileri

Tum E-Belge isteklerinde asagidaki header'lar kullanilir:

```
Content-Type: application/json
Accept-Charset: utf-8
Authorization: Bearer {{access_token}}
User-Agent: Zirve
```

### Parametre Degerleri Tablosu

| Parametre       | Deger | Anlami                                     |
|-----------------|-------|--------------------------------------------|
| InvoiceWay      | 1     | Giden Faturalar (Outgoing)                 |
| InvoiceWay      | 2     | Gelen Faturalar (Incoming)                 |
| DocumentType    | 1     | E-Arsiv Fatura / E-Fatura                  |
| DocumentType    | 2     | E-Mustahsil Makbuzu                        |
| DocumentType    | 3     | E-Serbest Meslek Makbuzu (SMM)             |
| Date            | -     | Format: YYYY/MM/DD (ornek: 2026/01/15)     |

### Degiskenler

Bu dokumanda `{{degisken}}` seklinde gosterilen degerler, onceki adimlardan elde edilen dinamik degerlerdir:

- `{{access_token}}` : Adim 3'te alinan JWT token
- `{{refresh_token}}` : Adim 3'te alinan yenileme tokeni
- `{{userId}}` : Adim 5'te alinan E-Belge kullanici ID'si (UUID formatinda)
- `{{tenantId}}` : Token icindeki "tenants" dizisinden alinan deger (ornek: GGNZ-9224)

---

## 2. KAYIT OLMA (REGISTER)

Sisteme yeni bir kullanici kayit etmek icin kullanilir.

### Adim 2.1: Kayit Sayfasini Ac (Cookie Al)

```
GET https://idmregister.zirveyazilim.net/register
```

**Header:**
```
User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0
Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8
```

**Amac:** Bu istek, `set-cookie` header'indan antiforgery cookie'sini almak icindir. Gelen cookie'leri saklayiniz.

### Adim 2.2: Kayit Formu Gonder

```
POST https://idmregister.zirveyazilim.net/Register
```

**Header:**
```
Content-Type: application/x-www-form-urlencoded; charset=UTF-8
X-Requested-With: XMLHttpRequest
User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 Edg/144.0.0.0
Accept: */*
Origin: https://idmregister.zirveyazilim.net
Referer: https://idmregister.zirveyazilim.net/register
Cookie: {{Adim 2.1'den alinan cookie'ler}}
```

**Body (x-www-form-urlencoded):**
```
model[firstName]=Omer
model[lastName]=Erdemis
model[email]=ornek@email.com
model[password]=Sifre123!
model[repeatPassword]=Sifre123!
model[acceptTermsOfService]=true
model[acceptProcessingPersonalData]=true
model[acceptInformationSharing]=true
model[credentials][0][value]=Sifre123!
model[credentials][0][temporary]=false
model[credentials][0][type]=password
```

**Basarili Yanit:** HTTP 200 ile JSON yanit doner.

---

## 3. GIRIS YAPMA (LOGIN) - 3 Adimli OAuth2 Akisi

Giris islemi OAuth2 Authorization Code akisini kullanir. Toplam 3 HTTP istegi gerektirir.

### Adim 3.1: Giris Sayfasini Al (Form Action URL'yi Cikart)

```
GET https://onlinekullanici.zirveyazilim.net/auth/realms/Zirve/protocol/openid-connect/auth?client_id=zirve-desktop&redirect_uri=wss://keycloak/signin-callback&response_type=code&scope=openid+profile+email&code_challenge_method=plain&code_challenge=qMkKMrE_GXCugfASFWUGQvOmrLnVEjddC7F8Wt0wcOI&state=8c3cb0b70a8b4dbb8089032932311c6c
```

**Header:**
```
User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36
Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8
```

**Onemli:** Bu istekte `redirect: manual` (yonlendirmeleri takip etme) ayarlanmalidir.

**Amac:** Donulen HTML icerigindeki `<form>` etiketinden `action` URL'sini almak. Bu URL her seferinde farkli olur, sabit degildir.

**Yapilmasi Gerekenler:**
1. Yanittaki `set-cookie` header'larindan gelen tum cookie'leri saklayiniz.
2. Eger yanit 302 redirect ise, `Location` header'indaki URL'yi takip ediniz ve o sayfadaki HTML'den `action` URL'sini cikartiniz.
3. HTML'deki `<form action="...">` degerini bulunuz. Bu deger `{{loginActionUrl}}` olarak kullanilacaktir.
4. `action` URL'sindeki `&amp;` ifadelerini `&` ile degistiriniz.

### Adim 3.2: Kullanici Bilgilerini Gonder (Authorization Code Al)

```
POST {{loginActionUrl}}
```

**Onemli:** `redirect: manual` olmalidir. Yonlendirmeleri otomatik takip etmemelisiniz.

**Header:**
```
Content-Type: application/x-www-form-urlencoded
User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36
Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8
Origin: https://onlinekullanici.zirveyazilim.net
Referer: {{loginActionUrl'nin alindigin sayfa URL'si}}
Cookie: {{Adim 3.1'den alinan tum cookie'ler}}
```

**Body (x-www-form-urlencoded):**
```
username=ornek@email.com
password=Sifre123!
credentialId=
```

**Basarili Yanit:** HTTP 302 redirect yanitinda `Location` header'i su formatta olur:

```
wss://keycloak/signin-callback?session_state=4b188239-27e2-4040-bf48-e1e5963a242f&code=BURASI_AUTHORIZATION_CODE
```

**Yapilmasi Gerekenler:**
1. `Location` header'indan `code=` parametresini alin. Bu `{{authCode}}` olarak kullanilacaktir.
2. `session_state=` parametresini de isteginize bagli saklayabilirsiniz.

**Dikkat:** `wss://` protokolu standart HTTP istemcilerinde hata verebilir. Bu nedenle yonlendirmeyi manual yapip sadece `Location` header'ini okumaniz gerekir.

**Basarisiz Yanit:** Eger kullanici adi veya sifre yanlis ise HTTP 200 ile giris sayfasi tekrar donulur. HTML iceriginde hata mesaji `kc-feedback-text` class'inda olur.

### Adim 3.3: Authorization Code ile Token Al

```
POST https://onlinekullanici.zirveyazilim.net/auth/realms/Zirve/protocol/openid-connect/token
```

**Header:**
```
Content-Type: application/x-www-form-urlencoded
User-Agent: Zirve
Accept-Charset: utf-8
```

**Body (x-www-form-urlencoded):**
```
client_id=zirve-desktop
grant_type=authorization_code
code={{authCode}}
redirect_uri=wss://keycloak/signin-callback
code_verifier=qMkKMrE_GXCugfASFWUGQvOmrLnVEjddC7F8Wt0wcOI
```

**Onemli Sabit Degerler:**
- `client_id` her zaman `zirve-desktop` olarak gonderilir.
- `code_verifier` her zaman `qMkKMrE_GXCugfASFWUGQvOmrLnVEjddC7F8Wt0wcOI` olarak gonderilir.
- `redirect_uri` her zaman `wss://keycloak/signin-callback` olarak gonderilir.

**Basarili Yanit (HTTP 200):**
```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIs...",
  "expires_in": 2498917,
  "refresh_expires_in": 1800,
  "refresh_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "Bearer",
  "id_token": "eyJhbGciOiJSUzI1NiIs...",
  "not-before-policy": 0,
  "session_state": "4b188239-27e2-4040-bf48-e1e5963a242f",
  "scope": "openid fiscaldataservice_access zreportservice_access einvoiceservice_access gibnaceservice_access contractservice_access companyservice_access email vps_access edocumentservice_access profile"
}
```

**Saklanacak Degerler:**
- `access_token` : Bundan sonraki tum isteklerde `Authorization: Bearer {{access_token}}` olarak kullanilacaktir.
- `refresh_token` : Token suresi dolunca yenilemek icin kullanilir.
- `access_token` icindeki `tenants` dizisinden `tenantId` degeri (ornek: `GGNZ-9224`) aylik ozet sorgusu icin gereklidir.

---

## 4. TOKEN YENILEME (REFRESH TOKEN)

Access token suresi dolunca yeni bir token almak icin kullanilir.

```
POST https://onlinekullanici.zirveyazilim.net/auth/realms/Zirve/protocol/openid-connect/token
```

**Header:**
```
Content-Type: application/x-www-form-urlencoded
User-Agent: Zirve
Accept-Charset: utf-8
```

**Body (x-www-form-urlencoded):**
```
client_id=zirve-desktop
grant_type=refresh_token
refresh_token={{refresh_token}}
```

**Basarili Yanit:** Adim 3.3 ile ayni formatta yeni `access_token` ve `refresh_token` donulur.

---

## 5. E-BELGE OTURUMU ACMA (FATURA AUTH)

Bu adim, E-Belge servisine ayri olarak kimlik dogrulamasi yapar ve belge islemleri icin gerekli olan `userId` degerini dondurur. Access token tek basina yeterli degildir, bu adim da zorunludur.

```
POST https://ebelgeurl.zirveyazilim.net/api/v1/user-management/authenticate
```

**Header:**
```
Content-Type: application/json
Accept-Charset: utf-8
Authorization: Bearer {{access_token}}
User-Agent: Zirve
```

**Body (JSON):**
```json
{
  "username": "ornek@email.com",
  "password": "Sifre123!",
  "taxNumber": "2520057195",
  "sourceApplication": "Musavir",
  "company": 2
}
```

**Parametre Aciklamalari:**
- `username` : Giris yapilan e-posta adresi
- `password` : Giris sifresi
- `taxNumber` : Kullanicinin kendi Vergi Kimlik Numarasi (VKN)
- `sourceApplication` : Sabit olarak `"Musavir"` gonderilir
- `company` : Sabit olarak `2` gonderilir (tamsayi)

**Basarili Yanit:**
```json
{
  "result": "50afd897-b889-48bd-943c-9cbca7ccc33e",
  "errorMessage": null,
  "validationErrors": null,
  "isSuccess": true
}
```

**Saklanacak Deger:**
- `result` : Bu deger `{{userId}}` olarak saklanir. UUID formatindadir. Bundan sonraki tum belge sorgularinda URL icinde kullanilir.

---

## 6. BELGE SORGULAMA (FATURA LISTELEME)

Tum belge sorgulari ayni endpoint'e yapilir, sadece parametreler degisir.

### Genel Istek Formati

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/{{userId}}/documents?TaxPayerTaxNumber={{vkn}}&TaxPayerIdentityNumber={{tckn}}&Date={{tarih}}&InvoiceWay={{yon}}&DocumentType={{tip}}
```

**Header:**
```
Content-Type: application/json
Accept-Charset: utf-8
Authorization: Bearer {{access_token}}
User-Agent: Zirve
```

**Query String Parametreleri:**

| Parametre                | Zorunlu | Aciklama                                      | Ornek Deger    |
|--------------------------|---------|-----------------------------------------------|----------------|
| TaxPayerTaxNumber        | Evet    | Sorgulanacak mukellefin Vergi Kimlik No (VKN)  | 2520057195     |
| TaxPayerIdentityNumber   | Evet    | Sorgulanacak mukellefin TC Kimlik No (TCKN)    | 13490741896    |
| Date                     | Evet    | Sorgulanacak gun (YYYY/MM/DD)                  | 2026/01/02     |
| InvoiceWay               | Evet    | 1 = Giden, 2 = Gelen                          | 2              |
| DocumentType             | Evet    | 1 = E-Arsiv/E-Fatura, 2 = Mustahsil, 3 = SMM | 1              |

**Onemli:** Tarih parametresi gun bazindadir. Bir ayin tum faturalarini cekebilmek icin her gun icin ayri istek atmaniz gerekir. Ornegin Ocak ayi icin 31 ayri istek yapilir.

---

### 6.1 Gelen E-Arsiv Fatura (InvoiceWay=2, DocumentType=1)

Bize gelen e-arsiv/e-faturalari sorgulamak icin kullanilir.

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/50afd897-b889-48bd-943c-9cbca7ccc33e/documents?TaxPayerTaxNumber=2520057195&TaxPayerIdentityNumber=13490741896&Date=2026/01/02&InvoiceWay=2&DocumentType=1
```

**Belge Bulunursa Yanit:**
```json
{
  "result": [
    {
      "sellerTaxNumber": "7870330132",
      "documentNumber": "SB82026000000016"
    }
  ],
  "errorMessage": null,
  "validationErrors": null,
  "isSuccess": true
}
```

**Belge Bulunamazsa Yanit:**
```json
{
  "errorMessage": {
    "message": "Ilgili tarih araliginda 2520057195, 13490741896 icin E-Arsiv Fatura bulunmamaktadir",
    "type": null,
    "code": 1207
  },
  "validationErrors": null,
  "isSuccess": false
}
```

**Not:** Yanittaki `sellerTaxNumber` ve `documentNumber` degerleri, faturanin XML icerigini almak icin (Adim 7) kullanilir.

---

### 6.2 Giden E-Arsiv Fatura (InvoiceWay=1, DocumentType=1)

Bizden giden e-arsiv/e-faturalari sorgulamak icin kullanilir. Istek formatı tamamen aynidir, sadece `InvoiceWay=1` olarak gonderilir.

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/{{userId}}/documents?TaxPayerTaxNumber=2520057195&TaxPayerIdentityNumber=13490741896&Date=2025/12/01&InvoiceWay=1&DocumentType=1
```

**Yanit Formati:** 6.1 ile aynidir.

---

### 6.3 Gelen E-Serbest Meslek Makbuzu / SMM (InvoiceWay=2, DocumentType=3)

Bize gelen e-serbest meslek makbuzlarini sorgulamak icin kullanilir.

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/{{userId}}/documents?TaxPayerTaxNumber=2520057195&TaxPayerIdentityNumber=13490741896&Date=2026/01/02&InvoiceWay=2&DocumentType=3
```

**Belge Bulunursa Yanit:**
```json
{
  "result": [
    {
      "sellerTaxNumber": "33307713366",
      "documentNumber": "SMM2025000000003"
    }
  ],
  "errorMessage": null,
  "validationErrors": null,
  "isSuccess": true
}
```

**Belge Bulunamazsa Yanit:**
```json
{
  "errorMessage": {
    "message": "Ilgili tarih araliginda 2520057195, 13490741896 icin E-Serbest Meslek Makbuzu bulunmamaktadir",
    "type": null,
    "code": 1207
  },
  "validationErrors": null,
  "isSuccess": false
}
```

---

### 6.4 Giden E-Serbest Meslek Makbuzu / SMM (InvoiceWay=1, DocumentType=3)

Bizden giden e-serbest meslek makbuzlarini sorgulamak icin kullanilir.

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/{{userId}}/documents?TaxPayerTaxNumber=2520057195&TaxPayerIdentityNumber=13490741896&Date=2025/12/03&InvoiceWay=1&DocumentType=3
```

**Yanit Formati:** 6.3 ile aynidir.

---

### 6.5 Gelen E-Mustahsil Makbuzu (InvoiceWay=2, DocumentType=2)

Bize gelen e-mustahsil makbuzlarini sorgulamak icin kullanilir.

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/{{userId}}/documents?TaxPayerTaxNumber=2520057195&TaxPayerIdentityNumber=13490741896&Date=2026/01/04&InvoiceWay=2&DocumentType=2
```

**Belge Bulunamazsa Yanit:**
```json
{
  "errorMessage": {
    "message": "Ilgili tarih araliginda 2520057195, 13490741896 icin E-Mustahsil Makbuzu bulunmamaktadir",
    "type": null,
    "code": 1207
  },
  "validationErrors": null,
  "isSuccess": false
}
```

**Belge Bulunursa Yanit:** 6.1 ile ayni formattadir (`sellerTaxNumber` ve `documentNumber` doner).

---

### 6.6 Giden E-Mustahsil Makbuzu (InvoiceWay=1, DocumentType=2)

Bizden giden e-mustahsil makbuzlarini sorgulamak icin kullanilir.

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/{{userId}}/documents?TaxPayerTaxNumber=2520057195&TaxPayerIdentityNumber=13490741896&Date=2025/12/08&InvoiceWay=1&DocumentType=2
```

**Yanit Formati:** 6.5 ile aynidir.

---

## 7. BELGE ICERIGI ALMA (XML / PDF)

Adim 6'da bulunan belgelerin icerigini (XML veya PDF) almak icin kullanilir.

### Istek Formati

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/{{userId}}/sellers/{{sellerTaxNumber}}/documents/{{documentNumber}}
```

**Header:**
```
Content-Type: application/json
Accept-Charset: utf-8
Authorization: Bearer {{access_token}}
User-Agent: Zirve
```

**URL Parametreleri:**

| Parametre       | Nereden Alinir                                          | Ornek Deger                                |
|-----------------|----------------------------------------------------------|--------------------------------------------|
| userId          | Adim 5'teki `result` degeri                              | 50afd897-b889-48bd-943c-9cbca7ccc33e       |
| sellerTaxNumber | Adim 6'daki yanittaki `sellerTaxNumber` degeri            | 8830347477                                 |
| documentNumber  | Adim 6'daki yanittaki `documentNumber` degeri             | VPS2026000610085                           |

### Ornek Istek

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/50afd897-b889-48bd-943c-9cbca7ccc33e/sellers/8830347477/documents/VPS2026000610085
```

### Yanit

**E-Arsiv Fatura (DocumentType=1):** Dumduz XML metni doner. Content-Type `text/xml` veya `application/xml` olacaktir. Bu XML, UBL (Universal Business Language) formatindadir.

**E-SMM (DocumentType=3):** PDF formatinda icerik doner. Content-Type `application/pdf` olacaktir.

**E-Mustahsil (DocumentType=2):** XML veya PDF olarak donebilir.

**Icerik Bulunamazsa:** Eger fatura Adim 6'da bulunmasina ragmen XML/PDF alinamazsa, bu faturanin icerigi henuz yuklenmedigi anlamina gelir. Bu durumda Adim 8'deki Internet Vergi Dairesi dogrulamasiyla tutar bilgisini alabilirsiniz.

---

## 8. INTERNET VERGI DAIRESI DOGRULAMASI (INCOMING)

XML bulunamayan veya teyit edilmek istenen gelen faturalar icin haftalik tarih araliklariyla sorgu yapilir. Bu endpoint, bulunan faturalarin tam detayini (tutar, vergi, doviz, mukellef bilgileri dahil) dondurur.

### Istek Formati

```
GET https://ebelgeurl.zirveyazilim.net/api/v1/user-management/users/{{userId}}/documents/incoming?TaxPayerTaxNumber={{vkn}}&StartDate={{baslangic}}&EndDate={{bitis}}&DocumentType=1
```

**Header:**
```
Content-Type: application/json
Accept-Charset: utf-8
Authorization: Bearer {{access_token}}
User-Agent: Zirve
```

**Query String Parametreleri:**

| Parametre            | Zorunlu | Aciklama                                  | Ornek Deger   |
|----------------------|---------|-------------------------------------------|---------------|
| TaxPayerTaxNumber    | Evet    | Mukellefin VKN'si                          | 2520057195    |
| StartDate            | Evet    | Tarih araligi baslangici (YYYY/MM/DD)      | 2026/01/01    |
| EndDate              | Evet    | Tarih araligi bitisi (YYYY/MM/DD)          | 2026/01/06    |
| DocumentType         | Evet    | 1 = E-Arsiv/E-Fatura                      | 1             |

**Not:** Adim 6'dan farki sudur: Bu endpoint gun bazinda degil, tarih araligi bazinda calisir. URL'de `/documents/incoming` kullanilir, normal sorgudaki `/documents` degildir.

### Basarili Yanit (Fatura Bulunursa)

```json
{
  "result": [
    {
      "documentNumber": "CNK2026000000007",
      "installationNumber": " ",
      "validityDate": "2026-01-01T18:28:32",
      "editDate": "2026-01-01T12:16:44",
      "cancelAppealDate": null,
      "cancelAppealStatus": null,
      "cancellationAppealResult": null,
      "taxpayerIdentityNumber": "",
      "taxpayerTaxNumber": "5590520718",
      "taxpayerTitle": "ALFA TUKETIM SANAYI TICARET ANONIM SIRKETI",
      "shippingType": "ELEKTRONIK",
      "currency": "TRY",
      "amountPayable": 877.55,
      "totalAmount": 868.86,
      "totalTaxAmount": 8.69,
      "exchangeRate": 1.0
    },
    {
      "documentNumber": "SB82026000000016",
      "installationNumber": " ",
      "validityDate": "2026-01-06T23:07:25",
      "editDate": "2026-01-05T15:03:35",
      "cancelAppealDate": null,
      "cancelAppealStatus": null,
      "cancellationAppealResult": null,
      "taxpayerIdentityNumber": "",
      "taxpayerTaxNumber": "7870330132",
      "taxpayerTitle": "SUPHAN BIRLIK GIDA INSAAT TEMIZLIK VE GUVENLIK SANAYI TICARET LIMITED SIRKETI",
      "shippingType": "ELEKTRONIK",
      "currency": "TRY",
      "amountPayable": 487.09,
      "totalAmount": 482.27,
      "totalTaxAmount": 4.82,
      "exchangeRate": 1.0
    }
  ],
  "errorMessage": null,
  "validationErrors": null,
  "isSuccess": true
}
```

**Yanit Alanlari Aciklamalari:**

| Alan                      | Aciklama                                                    |
|---------------------------|-------------------------------------------------------------|
| documentNumber            | Belge numarasi                                              |
| validityDate              | Faturanin gecerlilik tarihi (ISO 8601 formatinda)           |
| editDate                  | Faturanin duzenleme tarihi                                  |
| taxpayerTaxNumber         | Faturanin sahibinin VKN'si                                  |
| taxpayerTitle             | Faturanin sahibinin unvani                                  |
| taxpayerIdentityNumber    | Faturanin sahibinin TCKN'si (bos olabilir)                  |
| shippingType              | Gonderim sekli: ELEKTRONIK veya KAGIT                       |
| currency                  | Para birimi (TRY, USD, EUR vs.)                             |
| amountPayable             | Odenecek tutar (vergi dahil)                                |
| totalAmount               | Toplam tutar (vergisiz)                                     |
| totalTaxAmount            | Toplam KDV/vergi tutari                                     |
| exchangeRate              | Doviz kuru (TRY icin 1.0)                                   |
| cancelAppealDate          | Iptal basvuru tarihi (null = iptal yok)                     |
| cancelAppealStatus        | Iptal basvuru durumu                                        |
| cancellationAppealResult  | Iptal basvuru sonucu                                        |

### Basarisiz Yanit (Fatura Bulunamazsa)

```json
{
  "errorMessage": {
    "message": "Ilgili tarih araliginda 2520057195, icin E-Arsiv Fatura bulunmamaktadir",
    "type": null,
    "code": 1207
  },
  "validationErrors": null,
  "isSuccess": false
}
```

---

## 9. AYLIK FATURA OZETI

Bir mukellefin belirli bir aydaki tum faturalarinin sayisal ozetini almak icin kullanilir.

**Onemli:** Bu endpoint farkli bir sunucu adresine yapilir: `einvoiceservice-fs.zirveyazilim.net`

### Istek Formati

```
GET https://einvoiceservice-fs.zirveyazilim.net/api/v1/{{tenantId}}/taxpayers/invoices?FilterInput.IdentificationNumber={{vkn}}&FilterInput.InvoiceWay={{yon}}&FilterInput.StartDate={{baslangic}}&FilterInput.EndDate={{bitis}}&FilterInput.Size=50&FilterInput.CurrentPage=1
```

**Header:**
```
Content-Type: application/json
Accept-Charset: utf-8
Authorization: Bearer {{access_token}}
User-Agent: Zirve
Cookie: {{Cloudflare cookie'leri gerekebilir}}
```

**URL Parametreleri:**

| Parametre                          | Aciklama                                    | Ornek Deger  |
|------------------------------------|---------------------------------------------|--------------|
| tenantId (URL path icinde)         | Token'daki `tenants` degeriniden alinir      | GGNZ-9224    |
| FilterInput.IdentificationNumber  | Mukellef VKN                                 | 2520057195   |
| FilterInput.InvoiceWay            | 1 = Giden, 2 = Gelen                        | 2            |
| FilterInput.StartDate             | Baslangic tarihi (YYYY/MM/DD)                | 2026/01/01   |
| FilterInput.EndDate               | Bitis tarihi (YYYY/MM/DD)                    | 2026/01/31   |
| FilterInput.Size                  | Sayfa basina kayit sayisi                    | 50           |
| FilterInput.CurrentPage           | Sayfa numarasi                               | 1            |

### Ornek Istek

```
GET https://einvoiceservice-fs.zirveyazilim.net/api/v1/GGNZ-9224/taxpayers/invoices?FilterInput.IdentificationNumber=2520057195&FilterInput.InvoiceWay=2&FilterInput.StartDate=2026/01/01&FilterInput.EndDate=2026/01/31&FilterInput.Size=50&FilterInput.CurrentPage=1
```

### Basarili Yanit

```json
{
  "result": {
    "currentPage": 1,
    "size": 50,
    "count": 0,
    "pages": 0,
    "items": [],
    "hasPrevious": false,
    "hasNext": false
  },
  "errorMessage": null,
  "validationErrors": null,
  "isSuccess": true
}
```

**Not:** `count` degeri toplam fatura sayisini, `items` dizisi fatura detaylarini icerir. Sonuclar sayfalanmistir, `hasNext` true ise bir sonraki sayfa icin `CurrentPage` arttirilarak tekrar istek atilmalidir.

---

## 10. HATA YANITLARI

Tum isteklerde hata durumunda asagidaki formatta yanit donulur:

```json
{
  "errorMessage": {
    "message": "Hata mesaji buraya yazilir",
    "type": null,
    "code": 1207
  },
  "validationErrors": null,
  "isSuccess": false
}
```

**Bilinen Hata Kodlari:**

| Kod  | Anlami                                                  |
|------|----------------------------------------------------------|
| 1207 | Ilgili tarih araliginda belge bulunamadi                 |

**HTTP Durum Kodlari:**

| Kod | Anlami                                                    |
|-----|-----------------------------------------------------------|
| 200 | Basarili (JSON icinde `isSuccess` kontrol ediniz)         |
| 302 | Login adiminda basarili yonlendirme (code parametresi)    |
| 401 | Token suresi dolmus veya gecersiz                         |
| 500 | Sunucu hatasi                                             |

---

## 11. ONEMLI NOTLAR

1. **SSL Sertifikalari:** Gelistirme ortaminda SSL sertifika dogrulama hatalari alinabilir. Node.js'te `rejectUnauthorized: false` ayari kullanilabilir. Uretim ortaminda bu kesinlikle yapilmamalidir.

2. **User-Agent:** E-Belge servisine yapilan isteklerde User-Agent olarak `Zirve` kullaniniz. Kayit ve giris islemlerinde ise gercek bir tarayici User-Agent'i kullaniniz.

3. **Cookie Yonetimi:** Login akisinda cookie'lerin dogru sekilde saklanmasi ve sonraki isteklere eklenmesi zorunludur. Cookie jar destekleyen bir HTTP istemcisi kullaniniz.

4. **Tarih Formati:** Tum tarihlerde format `YYYY/MM/DD` seklindedir (bolu isareti ile).

5. **Token Suresi:** Access token belirli bir sure sonra gecersiz olur. `expires_in` degeri saniye cinsindendir. Token suresi dolmadan `refresh_token` ile yeni token alinmalidir.

6. **Gun Bazli Sorgulama:** Belge sorgulama (Adim 6) gun bazinda calisir. Bir ayin tamamini tarramak icin ayin her gunu icin ayri istek yapilmalidir. Ornegin 31 cekmeli bir ay icin: 31 gun x yon sayisi x belge tipi sayisi kadar istek gerekir.

7. **Sunucu Yuku:** Cok sayida istek yapildiginda sunucuya asiri yuk binmemesi icin istekler arasinda kisa bir bekleme suresi (100-200ms) konulmalidir.

8. **tenantId:** Aylik ozet sorgusu icin gereken `tenantId` degeri, access token'in payload'inda `tenants` dizisinde bulunur. JWT token decode edilerek bu deger elde edilebilir.
