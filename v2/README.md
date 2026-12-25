# God's Tear: Ekmek Savaşı

Allah ekmeği koruyor, karıncalar saldırıyor, askerlerin hazır.

Mobil için dikey bir kule savunma oyunu. Piknik örtüsünün ortasında bir somun ekmek var. Karıncalar kenardaki yuvalardan çıkıp ekmeği ısırıyor ve kırıntıyı yuvalarına taşımaya çalışıyor. Oyuncak askerlerini diziyorsun, ilahi güçlerini (Gözyaşı, Şimşek, Nur Kalkanı) kullanıyorsun. 25 dalgayı geçersen ekmek kurtuluyor, sonra istersen sonsuz modda devam ediyorsun.

## Oynanış

- **Askerler:** Piyade (seri atış, havayı da vurur), Alevci (koni alev + yanık, sürü avcısı), Nişancı (uzak menzil, zırh deler, en güçlüyü hedefler), Havancı (alan hasarı, yakını ve havayı vuramaz). Her asker 3 seviyeye kadar geliştirilir, satınca %70 geri gelir.
- **Karıncalar:** İşçi, Ateş Karıncası (hızlı), Asker Karınca (zırhlı), Kanatlı Karınca (uçar), Karınca Kraliçesi (10. ve 20. dalgada boss, işçi doğurur), Ana Kraliçe (25. dalgada son boss).
- **Kırıntı kuralı:** Isıran karınca kırıntıyı yuvasına taşır. Yuvaya varmadan vurulursa kırıntı ekmeğe geri döner.
- **İlahi güçler:** Gözyaşı (hedefli alan hasarı + yavaşlatan su birikintisi), Şimşek (4. dalgada açılır, en güçlü 7 karıncaya zincirleme yıldırım), Nur Kalkanı (8. dalgada açılır, ekmeği birkaç saniye dokunulmaz yapar).
- **Zorluk:** Er (kolay), Çavuş (normal), Komutan (zor).
- **Kayıt:** Her dalga sonunda otomatik kayıt alınır. Kaybedersen o dalgayı tekrar deneyebilirsin. Menüde "Devam et" ile kaldığın yerden sürer.
- **Klavye (masaüstü):** `1-4` asker seç, `Q/W/E` güçler, `Boşluk` dalgayı başlat, `U` geliştir, `Esc` iptal/duraklat.
- **Yakınlaştırma:** fare tekerleği, sahadaki +/− düğmeleri, `+`/`-`/`0` tuşları veya iki parmakla pinch. Yakınken sürükleyerek (ya da sağ tıkla sürükleyerek) kaydırılır.

## Çalıştırma

Derleme adımı yok. Dosyalar düz JavaScript.

```bash
npm start            # www/ klasörünü http://localhost:8080 adresinde sunar
```

Aynı ağdaki telefondan `http://<bilgisayar-ip>:8080` adresini açıp "Ana ekrana ekle" dersen tam ekran PWA olarak kurulur ve çevrimdışı çalışır.

Tek dosyalık sürüm (telefona atıp doğrudan açmak için):

```bash
npm run build        # dist/gods-tear.html
```

## Android APK (Capacitor)

Android Studio ve JDK kurulu olmalı.

```bash
npm install
npm run android:add      # android/ projesini oluşturur (bir kez)
npm run android:sync     # www/ değişince her seferinde
npm run android:open     # Android Studio'da aç, Run veya Build > Generate Signed Bundle
```

Oyunu dikey kilitlemek için `android/app/src/main/AndroidManifest.xml` içindeki `<activity>` etiketine `android:screenOrientation="portrait"` ekle. Paket adı `capacitor.config.json` içinde `com.yilkgames.godstear` olarak ayarlı; farklı bir hesapla yayınlanacaksa değiştir.

## Denge testi

`tools/balance-sim.js` gerçek oyun mantığını Node'da bir bot oyuncuyla oynatır ve her zorluk için sonucu yazar:

```bash
npm run sim
node tools/balance-sim.js 4 30 -v   # 4 koşu, 30. dalgaya kadar, dalga dalga döküm
```

Denge sayılarının hepsi `www/js/core/config.js` ve `www/js/core/waves.js` içinde.

## Yapı

```
www/
  index.html              HUD, dock, ekranlar
  css/style.css
  js/core/                saf oyun mantığı (DOM yok; Node'da da çalışır)
    util.js config.js waves.js world.js
  js/render/              canvas çizimi (sprite'lar, sahne, parçacıklar)
  js/audio.js             WebAudio ile sentezlenmiş efektler ve marş müziği
  js/storage.js ui.js input.js main.js
  sw.js manifest.webmanifest icons/
tools/
  balance-sim.js build.js
```

Görsel ve ses dosyası yok. Her şey kodla çiziliyor ve sentezleniyor.
