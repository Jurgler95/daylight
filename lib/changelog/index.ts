import type { Language } from '@/lib/i18n/language';

/**
 * Versionshistorie der App, gepflegt vom Deploy-Skill (`.claude/skills/deploy`).
 *
 * Neue Einträge kommen immer oben dazu. Jeder Punkt beschreibt eine Änderung, die in der App
 * sichtbar oder spürbar ist: keine Umbauten im Code, keine Abhängigkeiten, keine Tests.
 * Kurz halten, ein Satz pro Punkt. Jeder Eintrag steht in allen Sprachen der App, mit gleich vielen
 * Punkten in derselben Reihenfolge, das Wichtigste zuerst: die ersten Punkte zeigt die App nach
 * einem Update im Blatt „Neu in dieser Version"; die App zeigt die Sprache, die gerade eingestellt ist. Einträge
 * von vor Version 1.0.29 gibt es nur auf Deutsch und Englisch, die übrigen Sprachen zeigen dort das
 * Englische.
 */
export interface Release {
  /** Muss der `version` in `app.json` entsprechen. */
  version: string;
  /** Erscheinungsdatum als `YYYY-MM-DD`. */
  date: string;
  /** Kurze Stichpunkte je Sprache, jeweils ohne Satzzeichen am Ende. */
  changes: { de: string[]; en: string[] } & Partial<Record<Language, string[]>>;
  /**
   * Optional eine Zeile, die im Play Store unter „Neu in dieser Version“ über den Stichpunkten
   * steht, etwa bei einem großen Update. Nur dort, nicht in der App und nicht im GitHub-Release.
   */
  storeIntro?: Partial<Record<Language, string>>;
  /** Optional: nur so viele Punkte im Play Store, wenn alle zusammen über die 500 Zeichen dort kämen. */
  storePoints?: number;
  /**
   * Gesetzt bei einer Version, die in den Play Store geht. Ihre Punkte fassen dann alles seit dem
   * vorigen Store-Release zusammen, auch die Versionen dazwischen, die nur als APK auf GitHub kamen.
   * Die Updatehistorie klappt diese Zwischenversionen unter ihr zusammen, und das Blatt „Neu in
   * dieser Version" nimmt ihre Punkte statt der älteren. Ohne das Feld ist es eine reine GitHub-Version.
   */
  store?: true;
}

/** The points of `release` in `language`, English where an older entry lacks that language. */
export function changesIn(release: Release, language: Language): string[] {
  return release.changes[language] ?? release.changes.en;
}

export const RELEASES: Release[] = [
  {
    version: '1.10.2',
    date: '2026-12-31',
    changes: {
      de: ['Unter „Aktivitäten und Gruppen“ gibt es jetzt Gruppenvorlagen: acht fertige Gruppen, etwa „Körper“ oder „Ruhe und Auszeit“, aus denen du auswählst, was zu dir passt', 'Hast du eine Gruppe schon, ergänzt die Vorlage nur, was du auswählst'],
      en: ['“Activities and groups” now has group templates: eight ready-made groups, such as “Body” or “Rest and time out”, where you pick what suits you', 'If you already have a group, its template only adds what you choose'],
      es: ['En «Actividades y grupos» ahora hay plantillas de grupos: ocho grupos ya preparados, como «Cuerpo» o «Calma y tiempo para ti», de los que eliges lo que va contigo', 'Si ya tienes un grupo, su plantilla solo añade lo que elijas'],
      pt: ['Em “Atividades e grupos” agora há modelos de grupos: oito grupos prontos, como “Corpo” ou “Pausa e tempo para você”, para você escolher o que combina com você', 'Se você já tem um grupo, o modelo só acrescenta o que você escolher'],
      fr: ['Dans « Activités et groupes », tu trouves maintenant des modèles de groupes : huit groupes tout prêts, comme « Corps » ou « Pause et temps pour soi », où tu choisis ce qui te convient', 'Si tu as déjà un groupe, son modèle n’ajoute que ce que tu choisis'],
      it: ['In “Attività e gruppi” ora ci sono i modelli di gruppi: otto gruppi già pronti, come “Corpo” o “Pausa e tempo per te”, da cui scegli quello che fa per te', 'Se hai già un gruppo, il suo modello aggiunge solo quello che scegli'],
      nl: ['Onder ‘Activiteiten en groepen’ vind je nu groepssjablonen: acht kant-en-klare groepen, zoals ‘Lichaam’ of ‘Rust en tijd voor jezelf’, waaruit je kiest wat bij je past', 'Heb je een groep al, dan voegt het sjabloon alleen toe wat je kiest'],
      pl: ['W „Aktywności i grupy” są teraz szablony grup: osiem gotowych grup, na przykład „Ciało” lub „Spokój i czas dla siebie”, z których wybierasz to, co do Ciebie pasuje', 'Jeśli masz już daną grupę, szablon doda tylko to, co wybierzesz'],
      tr: ['“Aktiviteler ve gruplar” bölümünde artık grup şablonları var: “Beden” veya “Mola ve kendine zaman” gibi sekiz hazır gruptan sana uyanları seçebilirsin', 'Bir grup sende zaten varsa şablon yalnızca seçtiklerini ekler'],
      id: ['Di “Aktivitas dan grup” kini ada templat grup: delapan grup siap pakai, seperti “Tubuh” atau “Jeda dan waktu sendiri”, dan kamu tinggal memilih yang cocok untukmu', 'Jika kamu sudah punya grupnya, templat hanya menambahkan yang kamu pilih'],
    },
  },
  {
    version: '1.10.1',
    date: '2026-12-31',
    changes: {
      de: ['Wenn Android Daylight im Hintergrund beendet, fragt dich die App am nächsten Tag nicht mehr nach einem Eintrag für gestern, den du schon gespeichert hast', 'Ist ein Eintrag nicht für heute, steht sein Datum jetzt oben im Editor', '„Weiterer Eintrag“ steht auf „Heute“ jetzt über den Einträgen', 'Unter „Mehr“ kannst du Stimmungen umbenennen, ihre Stufe und ihr Symbol ändern oder sie archivieren, und bei mehr als fünf Stimmungen zeigt die Auswahl mehrere Reihen'],
      en: ['If Android closes Daylight in the background, the app no longer prompts you the next day to add a new entry for yesterday when you’ve already saved one', 'When an entry isn’t for today, its date now shows at the top of the entry screen', '“Another entry” now sits above your entries on “Today”', 'Under “More” you can rename moods, change their level and icon or archive them, and if you have more than five, they now appear in multiple rows when you pick a mood'],
      es: ['Si Android cierra Daylight en segundo plano, al día siguiente la app ya no te pide que añadas una entrada para ayer cuando ya habías guardado una', 'Si una entrada no es de hoy, su fecha aparece ahora en la parte superior del editor', '«Otra entrada» está ahora encima de tus entradas en «Hoy»', 'En «Más» puedes cambiar el nombre, el nivel y el icono de los estados de ánimo o archivarlos, y si tienes más de cinco, aparecen en varias filas al elegir uno'],
      pt: ['Se o Android fechar o Daylight em segundo plano, no dia seguinte o app não pede mais que você faça um novo registro para ontem se já tiver salvado um', 'Quando um registro não é de hoje, a data agora aparece no topo do editor', '“Outro registro” agora fica acima dos seus registros em “Hoje”', 'Em “Mais”, você pode mudar o nome, o nível e o ícone dos humores ou arquivá-los, e se tiver mais de cinco, eles aparecem em várias linhas na hora de escolher'],
      fr: ['Si Android ferme Daylight en arrière-plan, l’appli ne te demande plus le lendemain une entrée pour la veille alors que tu en as déjà enregistré une', 'Quand une entrée n’est pas pour aujourd’hui, sa date s’affiche maintenant en haut de l’éditeur', '« Autre entrée » se trouve maintenant au-dessus de tes entrées dans « Aujourd’hui »', 'Dans « Plus », tu peux changer le nom, le niveau et l’icône des humeurs ou les archiver, et à partir de six, le choix s’affiche sur plusieurs lignes'],
      it: ['Se Android chiude Daylight in background, il giorno dopo l’app non ti propone più di aggiungere una voce per il giorno prima se ne hai già salvata una', 'Se una voce non è di oggi, ora la data compare in alto nell’editor', '“Un’altra voce” ora si trova sopra le tue voci in “Oggi”', 'In “Altro” puoi cambiare il nome, il livello e l’icona degli umori o archiviarli, e se ne hai più di cinque, li trovi su più righe quando scegli l’umore'],
      nl: ['Als Android Daylight op de achtergrond afsluit, vraagt de app je de volgende dag niet meer om een nieuwe registratie voor gisteren als je er al een hebt opgeslagen', 'Is een registratie niet voor vandaag, dan staat de datum nu bovenaan in de editor', '‘Nog een registratie’ staat nu boven je registraties op ‘Vandaag’', 'Onder ‘Meer’ kun je de naam, het niveau en het icoon van stemmingen wijzigen of ze archiveren, en als je er meer dan vijf hebt, zie je bij het kiezen meerdere rijen'],
      pl: ['Jeśli Android zamknie Daylight w tle, następnego dnia aplikacja nie proponuje już dodania nowego wpisu za wczoraj, gdy poprzedni został już zapisany', 'Jeśli wpis jest z innego dnia niż dzisiaj, jego data jest teraz widoczna u góry edytora', '„Kolejny wpis” jest teraz nad wpisami na ekranie „Dziś”', 'W sekcji „Więcej” możesz zmieniać nazwy, poziomy i ikony nastrojów lub je archiwizować, a jeśli masz ich więcej niż pięć, przy wyborze zobaczysz je w kilku rzędach'],
      tr: ['Android Daylight’ı arka planda kapattığında, dünkü kaydını zaten kaydettiysen ertesi gün dün için yeni kayıt ekranı artık açılmıyor', 'Kayıt bugüne ait değilse tarihi artık düzenleme ekranının üstünde görünüyor', '“Bir kayıt daha” artık “Bugün” ekranında kayıtlarının üstünde yer alıyor', '“Diğer” bölümünde ruh hallerinin adını, seviyesini ve simgesini değiştirebilir veya onları arşivleyebilirsin, beşten fazla ruh hali varsa seçim ekranında birkaç satırda gösteriliyor'],
      id: ['Jika Android menutup Daylight di latar belakang, keesokan harinya aplikasi tidak lagi memintamu membuat entri baru untuk kemarin jika kamu sudah menyimpan satu entri', 'Jika entri bukan untuk hari ini, tanggalnya kini tampil di bagian atas editor', '“Entri lain” kini berada di atas entrimu di “Hari ini”', 'Di “Lainnya” kamu bisa mengubah nama, tingkat, dan ikon suasana hati atau mengarsipkannya, dan jika ada lebih dari lima, pilihan suasana hati ditampilkan dalam beberapa baris'],
    },
  },
  {
    version: '1.10.0',
    store: true,
    date: '2026-12-26',
    changes: {
      de: ['Hältst du einen Selbstversuch bis zum Ende durch, sagt dir Daylight am Tag danach Bescheid und feiert kurz mit dir, bevor du den Vergleich siehst', 'Ein beendeter Selbstversuch steht auf „Heute“ jetzt weiter oben'],
      en: ['When a self-experiment reaches its last day, Daylight lets you know the day after and celebrates briefly before showing the comparison', 'A finished self-experiment now sits higher up on “Today”'],
      es: ['Cuando un autoexperimento llega a su último día, Daylight te avisa al día siguiente y lo celebra un momento antes de mostrar la comparación', 'Un autoexperimento terminado aparece ahora más arriba en «Hoy»'],
      pt: ['Quando um autoexperimento chega ao último dia, o Daylight avisa no dia seguinte e comemora rapidinho antes de mostrar a comparação', 'Um autoexperimento terminado agora aparece mais no alto em “Hoje”'],
      fr: ['Quand une auto-expérience va jusqu’au dernier jour, Daylight te prévient le lendemain et fête ça un instant avant d’afficher la comparaison', 'Une auto-expérience terminée apparaît maintenant plus haut dans « Aujourd’hui »'],
      it: ['Quando un autoesperimento arriva all’ultimo giorno, Daylight ti avvisa il giorno dopo e festeggia un attimo prima di mostrarti il confronto', 'Un autoesperimento finito ora si trova più in alto in “Oggi”'],
      nl: ['Loopt een zelfexperiment tot en met de laatste dag, dan laat Daylight het je de dag erna weten en viert het even voordat je de vergelijking ziet', 'Een afgerond zelfexperiment staat nu hoger op ‘Vandaag’'],
      pl: ['Gdy eksperyment na sobie potrwa do ostatniego dnia, Daylight powiadomi Cię następnego dnia i przez chwilę to uczci, zanim pokaże porównanie', 'Zakończony eksperyment na sobie jest teraz wyżej na ekranie „Dziś”'],
      tr: ['Kişisel deneyin son gününe ulaştığında Daylight ertesi gün haber verir ve karşılaştırmayı göstermeden önce kısa bir kutlama yapar', 'Biten bir kişisel deney artık “Bugün” ekranında daha yukarıda duruyor'],
      id: ['Saat eksperimen pribadi mencapai hari terakhir, Daylight memberi tahu keesokan harinya dan merayakannya sejenak sebelum menampilkan perbandingan', 'Eksperimen pribadi yang selesai kini tampil lebih atas di “Hari ini”'],
    },
  },
  {
    version: '1.9.0',
    store: true,
    date: '2026-12-23',
    changes: {
      de: ['Auf dem Umschlag deiner Zeitkapsel geht die Sonne auf und beim Versiegeln und Öffnen leuchtet das goldene Siegel kurz auf'],
      en: ['Your time capsule envelope now shows a sunrise, and the golden seal glows briefly when you seal or open your letter'],
      es: ['El sobre de tu cápsula del tiempo muestra un amanecer y el sello dorado brilla un instante al sellar o abrir la carta'],
      pt: ['O envelope da sua cápsula do tempo agora traz um nascer do sol e o selo dourado brilha por um instante ao lacrar ou abrir a carta'],
      fr: ['Un soleil levant orne l’enveloppe de ta capsule temporelle et le sceau doré s’illumine un instant quand tu scelles ou ouvres ta lettre'],
      it: ['Sulla busta della tua capsula del tempo sorge il sole e il sigillo dorato si illumina per un istante quando sigilli o apri la lettera'],
      nl: ['Op de envelop van je tijdcapsule komt de zon op en het gouden zegel licht even op als je de brief verzegelt of opent'],
      pl: ['Na kopercie Twojej kapsuły czasu wschodzi słońce, a złota pieczęć rozbłyska na chwilę, gdy pieczętujesz lub otwierasz list'],
      tr: ['Zaman kapsülünün zarfında güneş doğuyor ve mektubunu mühürlerken ya da açarken altın mühür kısa bir an parlıyor'],
      id: ['Amplop kapsul waktumu kini bergambar matahari terbit dan segel emasnya berkilau sejenak saat kamu menyegel atau membuka surat'],
    },
  },
  {
    version: '1.8.0',
    store: true,
    date: '2026-12-22',
    changes: {
      de: ['Schreib dir in einer Zeitkapsel einen Brief mit Fotos, Fragen und Vorhersagen und wähle, wann du ihn öffnen kannst', 'Entdecke im Jahresrückblick persönliche Rekorde und tippe dich direkt zum jeweiligen Tag', 'Im Eintrag siehst du bei der Frage zu deinem Selbstversuch, wie weit du schon bist, und kommst mit einem Tipp zum Zwischenstand', 'Aufwendige Auswertungen rechnen in kleineren Schritten und bremsen die App weniger'],
      en: ['Seal a letter to yourself with photos, questions and predictions in a time capsule and choose when to open it', 'Explore personal records in your year in review and tap to revisit each day', 'The self-experiment question in your entry now shows how far along you are and takes you to the interim result', 'Heavy calculations now run in smaller steps and slow the app down less'],
      es: ['Escríbete una carta con fotos, preguntas y predicciones en una cápsula del tiempo y elige cuándo abrirla', 'Descubre tus récords personales en el resumen anual y toca cada uno para volver a ese día', 'La pregunta sobre tu autoexperimento en la entrada muestra cuánto llevas y te lleva al resultado parcial', 'Los cálculos pesados se hacen en pasos más pequeños y frenan menos la app'],
      pt: ['Escreva uma carta para você com fotos, perguntas e previsões em uma cápsula do tempo e escolha quando abrir', 'Descubra seus recordes pessoais no resumo anual e toque em cada um para rever aquele dia', 'A pergunta sobre seu autoexperimento no registro mostra em que dia você está e leva ao resultado parcial', 'Os cálculos pesados rodam em etapas menores e deixam o app menos lento'],
      fr: ['Glisse une lettre pour toi avec des photos, des questions et des prédictions dans une capsule temporelle et choisis sa date d’ouverture', 'Découvre tes records personnels dans le bilan annuel et touche un record pour revoir la journée', 'Dans l’entrée, la question sur ton auto-expérience montre où tu en es et ouvre le point d’étape', 'Les calculs lourds avancent par petites étapes et ralentissent moins l’app'],
      it: ['Scriviti una lettera con foto, domande e previsioni in una capsula del tempo e scegli quando aprirla', 'Scopri i tuoi record personali nel riepilogo annuale e toccali per rivedere quei giorni', 'Nella voce, la domanda sul tuo autoesperimento mostra a che punto sei e porta al risultato parziale', 'I calcoli più pesanti procedono a piccoli passi e rallentano meno l’app'],
      nl: ['Schrijf jezelf een brief met foto’s, vragen en voorspellingen in een tijdcapsule en kies wanneer je die mag openen', 'Ontdek je persoonlijke records in het jaaroverzicht en tik erop om die dag terug te zien', 'Bij de vraag over je zelfexperiment in de registratie zie je hoe ver je bent en tik je door naar de tussenstand', 'Zware berekeningen lopen in kleinere stappen en vertragen de app minder'],
      pl: ['Napisz do siebie list ze zdjęciami, pytaniami i przewidywaniami, zamknij go w kapsule czasu i wybierz datę otwarcia', 'Odkryj swoje rekordy w podsumowaniu roku i dotknij rekordu, by wrócić do tego dnia', 'Pytanie o eksperyment na sobie we wpisie pokazuje, który to dzień, i prowadzi do stanu pośredniego', 'Wymagające obliczenia działają w mniejszych krokach i mniej spowalniają aplikację'],
      tr: ['Zaman kapsülünde kendine fotoğraflar, sorular ve tahminler içeren bir mektup yaz ve ne zaman açacağını seç', 'Yıl özetinde kişisel rekorlarını keşfet ve o güne dönmek için rekora dokun', 'Kayıttaki kişisel deney sorusu artık kaçıncı günde olduğunu gösterir ve seni ara duruma götürür', 'Ağır hesaplamalar daha küçük adımlarla çalışır ve uygulamayı daha az yavaşlatır'],
      id: ['Tulis surat untuk dirimu dengan foto, pertanyaan, dan prediksi dalam kapsul waktu lalu pilih kapan kamu bisa membukanya', 'Temukan rekor pribadimu di ringkasan tahunan dan ketuk untuk kembali ke hari itu', 'Pertanyaan eksperimen pribadi di entri kini menunjukkan sudah hari ke berapa dan membuka hasil sementara', 'Perhitungan berat berjalan dalam langkah lebih kecil sehingga aplikasi tidak terlalu melambat'],
    },
  },
  {
    version: '1.7.1',
    date: '2026-12-22',
    changes: {
      de: ['Schreib dir in einer Zeitkapsel einen Brief mit Fotos, Fragen und Vorhersagen und wähle, wann du ihn öffnen kannst', 'Entdecke im Jahresrückblick persönliche Rekorde und tippe dich direkt zum jeweiligen Tag'],
      en: ['Seal a letter to yourself with photos, questions and predictions in a time capsule and choose when to open it', 'Explore personal records in your year in review and tap to revisit each day'],
      es: ['Escríbete una carta con fotos, preguntas y predicciones en una cápsula del tiempo y elige cuándo abrirla', 'Descubre tus récords personales en el resumen anual y toca cada uno para volver a ese día'],
      pt: ['Escreva uma carta para você com fotos, perguntas e previsões em uma cápsula do tempo e escolha quando abrir', 'Descubra seus recordes pessoais no resumo anual e toque em cada um para rever aquele dia'],
      fr: ['Glisse une lettre pour toi avec des photos, des questions et des prédictions dans une capsule temporelle et choisis sa date d’ouverture', 'Découvre tes records personnels dans le bilan annuel et touche un record pour revoir la journée'],
      it: ['Scriviti una lettera con foto, domande e previsioni in una capsula del tempo e scegli quando aprirla', 'Scopri i tuoi record personali nel riepilogo annuale e toccali per rivedere quei giorni'],
      nl: ['Schrijf jezelf een brief met foto’s, vragen en voorspellingen in een tijdcapsule en kies wanneer je die mag openen', 'Ontdek je persoonlijke records in het jaaroverzicht en tik erop om die dag terug te zien'],
      pl: ['Napisz do siebie list ze zdjęciami, pytaniami i przewidywaniami, zamknij go w kapsule czasu i wybierz datę otwarcia', 'Odkryj swoje rekordy w podsumowaniu roku i dotknij rekordu, by wrócić do tego dnia'],
      tr: ['Zaman kapsülünde kendine fotoğraflar, sorular ve tahminler içeren bir mektup yaz ve ne zaman açacağını seç', 'Yıl özetinde kişisel rekorlarını keşfet ve o güne dönmek için rekora dokun'],
      id: ['Tulis surat untuk dirimu dengan foto, pertanyaan, dan prediksi dalam kapsul waktu lalu pilih kapan kamu bisa membukanya', 'Temukan rekor pribadimu di ringkasan tahunan dan ketuk untuk kembali ke hari itu'],
    },
  },
  {
    version: '1.7.0',
    store: true,
    date: '2026-12-14',
    changes: {
      de: [
        'Neu: „Tag markieren“ im Eintrag, markierte Tage zeigt der Kalender mit einem Lesezeichen',
        'Füllwörter wie „and“ oder „le“ fehlen jetzt in allen Sprachen bei den Wörtern, und eigene Wörter blendest du mit langem Drücken aus',
        'Geteilte Bilder sagen jetzt, wo es Daylight gibt',
      ],
      en: [
        'New: “Mark day” in an entry, and the calendar shows marked days with a bookmark',
        'Filler words like “and” or “the” are now left out of your words in every language, and you can hide any word with a long press',
        'Shared pictures now say where to get Daylight',
      ],
      es: [
        'Nuevo: “Marcar día” en la entrada, y el calendario muestra los días marcados con un marcador',
        'Las palabras de relleno como “y” o “el” ya no aparecen en tus palabras en ningún idioma, y puedes ocultar cualquier palabra manteniéndola pulsada',
        'Las imágenes compartidas indican dónde conseguir Daylight',
      ],
      pt: [
        'Novo: “Marcar dia” no registro, e o calendário mostra os dias marcados com um marcador',
        'Palavras de preenchimento como “e” ou “o” não aparecem mais nas suas palavras em nenhum idioma, e você pode ocultar qualquer palavra tocando e segurando',
        'As imagens compartilhadas agora dizem onde baixar o Daylight',
      ],
      fr: [
        'Nouveau : « Marquer le jour » dans une entrée, et le calendrier affiche les jours marqués avec un signet',
        'Les mots vides comme « et » ou « le » n’apparaissent plus dans vos mots, quelle que soit la langue, et un appui long masque n’importe quel mot',
        'Les images partagées indiquent où trouver Daylight',
      ],
      it: [
        'Novità: “Segna il giorno” nella voce, e il calendario mostra i giorni segnati con un segnalibro',
        'Le parole vuote come “e” o “il” non compaiono più tra le tue parole in nessuna lingua, e puoi nascondere qualsiasi parola tenendola premuta',
        'Le immagini condivise indicano dove trovare Daylight',
      ],
      nl: [
        'Nieuw: “Dag markeren” in een registratie, en de kalender toont gemarkeerde dagen met een bladwijzer',
        'Stopwoorden zoals “en” of “de” staan niet meer tussen je woorden, in elke taal, en met lang indrukken verberg je elk woord',
        'Gedeelde afbeeldingen vertellen nu waar je Daylight krijgt',
      ],
      pl: [
        'Nowość: „Oznacz dzień” we wpisie, a kalendarz pokazuje oznaczone dni zakładką',
        'Słowa wypełniacze jak „i” czy „to” nie pojawiają się już w twoich słowach w żadnym języku, a każde słowo ukryjesz długim naciśnięciem',
        'Udostępniane obrazy mówią teraz, gdzie pobrać Daylight',
      ],
      tr: [
        'Yeni: Kayıtta “Günü işaretle”, takvim işaretli günleri bir yer imiyle gösterir',
        '“ve” ya da “bir” gibi dolgu kelimeleri artık hiçbir dilde kelimelerin arasında çıkmaz, istediğin kelimeyi uzun basarak gizleyebilirsin',
        'Paylaşılan görseller artık Daylight’ın nereden indirileceğini söylüyor',
      ],
      id: [
        'Baru: “Tandai hari” di entri, dan kalender menampilkan hari yang ditandai dengan penanda',
        'Kata pengisi seperti “dan” atau “yang” tidak lagi muncul di kata-katamu dalam bahasa apa pun, dan kamu bisa menyembunyikan kata apa saja dengan menekannya lama',
        'Gambar yang dibagikan kini memberi tahu di mana mendapatkan Daylight',
      ],
    },
  },
  {
    version: '1.6.1',
    store: true,
    date: '2026-12-14',
    changes: {
      de: ['Beim Tabwechsel bleibt das Symbol ruhig, und Schaltflächen geben beim Antippen schneller sichtbare Rückmeldung'],
      en: ['Tab icons stay still when you switch tabs, and buttons give quicker visual feedback when tapped'],
      es: ['Los iconos se mantienen quietos al cambiar de pestaña y los botones responden antes al tocarlos'],
      pt: ['Os ícones ficam parados ao trocar de aba, e os botões respondem mais rápido ao toque'],
      fr: ['Les icônes restent immobiles quand vous changez d’onglet et les boutons réagissent plus vite au toucher'],
      it: ['Le icone restano ferme quando cambi scheda e i pulsanti reagiscono più rapidamente al tocco'],
      nl: ['De pictogrammen blijven op hun plek als je van tabblad wisselt en knoppen reageren sneller op aanraking'],
      pl: ['Ikony pozostają nieruchome przy zmianie karty, a przyciski szybciej reagują na dotyk'],
      tr: ['Sekme değiştirirken simgeler sabit kalır ve düğmeler dokunuşa daha hızlı tepki verir'],
      id: ['Ikon tetap diam saat kamu berpindah tab, dan tombol merespons lebih cepat saat diketuk'],
    },
  },
  {
    version: '1.6.0',
    store: true,
    date: '2026-12-14',
    changes: {
      de: [
        'Auch sehr große Sicherungen mit vielen Fotos lassen sich importieren, mit Fortschrittsanzeige',
        'Ein neuer Eintrag kann mit einem Tipp die Aktivitäten und Werte des letzten Eintrags von heute übernehmen',
        'Im Kalender kannst du ein ganzes Jahr zurückblättern und mit „Früheren Tag nachtragen“ jeden Tag wählen',
        'Der Stimmungsbericht kann das ganze Tagebuch umfassen (Zeitraum „Alles“)',
        'Fotos lassen sich wieder zuverlässig hinzufügen, und Karten überlappen ohne Systemanimationen nicht mehr',
      ],
      en: [
        'Even very large backups with many photos can be imported, with a progress bar',
        'A new entry can take over the activities and values of today’s last entry with one tap',
        'The calendar goes back a whole year, and “Fill in an earlier day” lets you pick any day',
        'The mood report can cover the whole diary (period “All”)',
        'Adding photos works reliably again, and cards no longer overlap without system animations',
      ],
      es: [
        'Ahora se pueden importar copias de seguridad muy grandes con muchas fotos, con barra de progreso',
        'Una nueva entrada puede usar con un toque las actividades y valores de la última entrada de hoy',
        'El calendario llega a un año atrás, y con “Completar un día anterior” puedes elegir cualquier día',
        'El informe del estado de ánimo puede abarcar todo el diario (periodo “Todo”)',
        'Añadir fotos vuelve a funcionar siempre, y las tarjetas ya no se superponen sin animaciones del sistema',
      ],
      pt: [
        'Backups muito grandes com muitas fotos agora podem ser importados, com barra de progresso',
        'Um novo registro pode usar com um toque as atividades e valores do último registro de hoje',
        'O calendário volta um ano inteiro, e com “Preencher um dia anterior” você escolhe qualquer dia',
        'O relatório de humor pode abranger todo o diário (período “Tudo”)',
        'Adicionar fotos voltou a funcionar sempre, e os cartões não se sobrepõem mais sem animações do sistema',
      ],
      fr: [
        'Même les très grandes sauvegardes avec beaucoup de photos s’importent, avec une barre de progression',
        'Une nouvelle saisie peut reprendre d’un geste les activités et valeurs de la dernière saisie du jour',
        'Le calendrier remonte une année entière, et « Compléter un jour passé » permet de choisir n’importe quel jour',
        'Le rapport d’humeur peut couvrir tout le journal (période « Tout »)',
        'L’ajout de photos refonctionne à chaque fois, et les cartes ne se chevauchent plus sans animations du système',
      ],
      it: [
        'Ora si possono importare anche backup molto grandi con tante foto, con barra di avanzamento',
        'Una nuova annotazione può riprendere con un tocco le attività e i valori dell’ultima annotazione di oggi',
        'Il calendario torna indietro di un anno intero, e con “Compila un giorno passato” puoi scegliere qualsiasi giorno',
        'Il report dell’umore può coprire tutto il diario (periodo “Tutto”)',
        'Aggiungere foto funziona di nuovo sempre, e le schede non si sovrappongono più senza animazioni di sistema',
      ],
      nl: [
        'Ook heel grote back-ups met veel foto’s kun je importeren, met een voortgangsbalk',
        'Een nieuwe registratie kan met één tik de activiteiten en waarden van de laatste registratie van vandaag overnemen',
        'De kalender gaat een heel jaar terug, en met „Eerdere dag invullen” kies je elke dag',
        'Het stemmingsrapport kan het hele dagboek beslaan (periode „Alles”)',
        'Foto’s toevoegen werkt weer altijd, en kaarten overlappen niet meer zonder systeemanimaties',
      ],
      pl: [
        'Można teraz importować nawet bardzo duże kopie zapasowe z wieloma zdjęciami, z paskiem postępu',
        'Nowy wpis może jednym dotknięciem przejąć aktywności i wartości z ostatniego dzisiejszego wpisu',
        'Kalendarz sięga cały rok wstecz, a „Uzupełnij wcześniejszy dzień” pozwala wybrać dowolny dzień',
        'Raport nastroju może obejmować cały dziennik (okres „Wszystko”)',
        'Dodawanie zdjęć znów działa niezawodnie, a karty nie nachodzą na siebie bez animacji systemowych',
      ],
      tr: [
        'Çok sayıda fotoğraf içeren çok büyük yedekler de artık ilerleme çubuğuyla içe aktarılabiliyor',
        'Yeni bir kayıt, bugünün son kaydındaki etkinlikleri ve değerleri tek dokunuşla alabiliyor',
        'Takvim bir yıl geriye gidiyor ve “Önceki bir günü doldur” ile istediğin günü seçebiliyorsun',
        'Ruh hali raporu tüm günlüğü kapsayabiliyor (“Tümü” dönemi)',
        'Fotoğraf eklemek yine her zaman çalışıyor ve kartlar sistem animasyonları kapalıyken üst üste binmiyor',
      ],
      id: [
        'Cadangan yang sangat besar dengan banyak foto kini bisa diimpor, dengan bilah kemajuan',
        'Catatan baru bisa memakai aktivitas dan nilai dari catatan terakhir hari ini dengan sekali ketuk',
        'Kalender mundur hingga setahun penuh, dan dengan “Isi hari sebelumnya” kamu bisa memilih hari mana pun',
        'Laporan suasana hati bisa mencakup seluruh jurnal (periode “Semua”)',
        'Menambahkan foto kembali selalu berhasil, dan kartu tidak lagi tumpang tindih tanpa animasi sistem',
      ],
    },
  },
  {
    version: '1.5.2',
    date: '2026-12-13',
    changes: {
      de: [
        'Auch sehr große Sicherungen mit vielen Fotos lassen sich importieren, mit Fortschrittsanzeige',
        'Ein neuer Eintrag kann mit einem Tipp die Aktivitäten und Werte des letzten Eintrags von heute übernehmen',
        'Im Kalender kannst du ein ganzes Jahr zurückblättern und mit „Früheren Tag nachtragen“ jeden Tag wählen',
        'Der Stimmungsbericht kann jetzt das ganze Tagebuch umfassen (Zeitraum „Alles“)',
      ],
      en: [
        'Even very large backups with many photos can be imported, with a progress bar',
        'A new entry can take over the activities and values of today’s last entry with one tap',
        'The calendar goes back a whole year, and “Fill in an earlier day” lets you pick any day',
        'The mood report can now cover the whole diary (period “All”)',
      ],
      es: [
        'Ahora se pueden importar copias de seguridad muy grandes con muchas fotos, con barra de progreso',
        'Una nueva entrada puede usar con un toque las actividades y valores de la última entrada de hoy',
        'El calendario llega a un año atrás, y con “Completar un día anterior” puedes elegir cualquier día',
        'El informe del estado de ánimo ahora puede abarcar todo el diario (periodo “Todo”)',
      ],
      pt: [
        'Backups muito grandes com muitas fotos agora podem ser importados, com barra de progresso',
        'Um novo registro pode usar com um toque as atividades e valores do último registro de hoje',
        'O calendário volta um ano inteiro, e com “Preencher um dia anterior” você escolhe qualquer dia',
        'O relatório de humor agora pode abranger todo o diário (período “Tudo”)',
      ],
      fr: [
        'Même les très grandes sauvegardes avec beaucoup de photos s’importent, avec une barre de progression',
        'Une nouvelle saisie peut reprendre d’un geste les activités et valeurs de la dernière saisie du jour',
        'Le calendrier remonte une année entière, et « Compléter un jour passé » permet de choisir n’importe quel jour',
        'Le rapport d’humeur peut désormais couvrir tout le journal (période « Tout »)',
      ],
      it: [
        'Ora si possono importare anche backup molto grandi con tante foto, con barra di avanzamento',
        'Una nuova annotazione può riprendere con un tocco le attività e i valori dell’ultima annotazione di oggi',
        'Il calendario torna indietro di un anno intero, e con “Compila un giorno passato” puoi scegliere qualsiasi giorno',
        'Il report dell’umore ora può coprire tutto il diario (periodo “Tutto”)',
      ],
      nl: [
        'Ook heel grote back-ups met veel foto’s kun je importeren, met een voortgangsbalk',
        'Een nieuwe registratie kan met één tik de activiteiten en waarden van de laatste registratie van vandaag overnemen',
        'De kalender gaat een heel jaar terug, en met „Eerdere dag invullen” kies je elke dag',
        'Het stemmingsrapport kan nu het hele dagboek beslaan (periode „Alles”)',
      ],
      pl: [
        'Można teraz importować nawet bardzo duże kopie zapasowe z wieloma zdjęciami, z paskiem postępu',
        'Nowy wpis może jednym dotknięciem przejąć aktywności i wartości z ostatniego dzisiejszego wpisu',
        'Kalendarz sięga cały rok wstecz, a „Uzupełnij wcześniejszy dzień” pozwala wybrać dowolny dzień',
        'Raport nastroju może teraz obejmować cały dziennik (okres „Wszystko”)',
      ],
      tr: [
        'Çok sayıda fotoğraf içeren çok büyük yedekler de artık ilerleme çubuğuyla içe aktarılabiliyor',
        'Yeni bir kayıt, bugünün son kaydındaki etkinlikleri ve değerleri tek dokunuşla alabiliyor',
        'Takvim bir yıl geriye gidiyor ve “Önceki bir günü doldur” ile istediğin günü seçebiliyorsun',
        'Ruh hali raporu artık tüm günlüğü kapsayabiliyor (“Tümü” dönemi)',
      ],
      id: [
        'Cadangan yang sangat besar dengan banyak foto kini bisa diimpor, dengan bilah kemajuan',
        'Catatan baru bisa memakai aktivitas dan nilai dari catatan terakhir hari ini dengan sekali ketuk',
        'Kalender mundur hingga setahun penuh, dan dengan “Isi hari sebelumnya” kamu bisa memilih hari mana pun',
        'Laporan suasana hati kini bisa mencakup seluruh jurnal (periode “Semua”)',
      ],
    },
  },
  {
    version: '1.5.1',
    date: '2026-12-11',
    changes: {
      de: ['Karten auf Heute und im Eintrag überlappen nicht mehr, wenn die Systemanimationen ausgeschaltet sind'],
      en: ['Cards on Today and in the entry no longer overlap when system animations are turned off'],
      es: ['Las tarjetas de Hoy y de la entrada ya no se superponen cuando las animaciones del sistema están desactivadas'],
      pt: ['Os cartões em Hoje e na entrada não se sobrepõem mais quando as animações do sistema estão desativadas'],
      fr: ["Les cartes d'Aujourd'hui et de la saisie ne se chevauchent plus quand les animations du système sont désactivées"],
      it: ["Le schede di Oggi e dell'annotazione non si sovrappongono più quando le animazioni di sistema sono disattivate"],
      nl: ['Kaarten op Vandaag en in de invoer overlappen niet meer als systeemanimaties uitstaan'],
      pl: ['Karty na ekranie Dziś i we wpisie nie nachodzą już na siebie, gdy animacje systemowe są wyłączone'],
      tr: ['Sistem animasyonları kapalıyken Bugün ekranındaki ve kayıttaki kartlar artık üst üste binmiyor'],
      id: ['Kartu di Hari ini dan di catatan tidak lagi saling tumpang tindih saat animasi sistem dimatikan'],
    },
  },
  {
    version: '1.5.0',
    store: true,
    date: '2026-12-08',
    changes: {
      de: [
        'Die Frage nach der Abend-Erinnerung kommt erst nach deinem ersten Eintrag',
        'Wer „Später“ wählt, bekommt nach drei Tagen mit Eintrag einmal eine ruhige Karte auf Heute',
        'In der ersten Woche zeigt Heute, wie viele Tage bis zu den ersten Mustern fehlen',
      ],
      en: [
        'The evening reminder question now comes after your first entry',
        'If you pick “Later”, Today offers it once more as a quiet card after three days with an entry',
        'In the first week, Today shows how many days are left until the first patterns appear',
      ],
      es: [
        'La pregunta por el recordatorio nocturno llega después de tu primera entrada',
        'Si eliges “Más tarde”, Hoy te lo ofrece una vez más en una tarjeta discreta tras tres días con entrada',
        'En la primera semana, Hoy muestra cuántos días faltan para los primeros patrones',
      ],
      pt: [
        'A pergunta sobre o lembrete à noite agora vem depois do seu primeiro registro',
        'Se você escolher “Depois”, Hoje oferece de novo uma vez, num cartão discreto, após três dias com registro',
        'Na primeira semana, Hoje mostra quantos dias faltam para os primeiros padrões',
      ],
      fr: [
        'La question du rappel du soir arrive après ta première entrée',
        'Si tu choisis « Plus tard », Aujourd’hui le propose encore une fois dans une carte discrète après trois jours notés',
        'La première semaine, Aujourd’hui indique combien de jours manquent avant les premières tendances',
      ],
      it: [
        'La domanda sul promemoria serale arriva dopo la tua prima voce',
        'Se scegli “Più tardi”, Oggi te lo propone ancora una volta in una scheda discreta dopo tre giorni registrati',
        'Nella prima settimana, Oggi mostra quanti giorni mancano ai primi andamenti',
      ],
      nl: [
        'De vraag over de avondherinnering komt nu na je eerste notitie',
        'Kies je “Later”, dan biedt Vandaag het na drie dagen met een notitie nog één keer aan als rustige kaart',
        'In de eerste week laat Vandaag zien hoeveel dagen er nog nodig zijn voor de eerste patronen',
      ],
      pl: [
        'Pytanie o wieczorne przypomnienie pojawia się dopiero po pierwszym wpisie',
        'Jeśli wybierzesz „Później”, po trzech dniach z wpisem Dziś zaproponuje je jeszcze raz w spokojnej karcie',
        'W pierwszym tygodniu Dziś pokazuje, ile dni brakuje do pierwszych wzorców',
      ],
      tr: [
        'Akşam hatırlatıcısı sorusu artık ilk kaydından sonra geliyor',
        '“Sonra” dersen, kaydı olan üç günün ardından Bugün bunu bir kez daha sakin bir kartla sunar',
        'İlk hafta Bugün, ilk örüntülere kaç gün kaldığını gösterir',
      ],
      id: [
        'Pertanyaan pengingat malam kini muncul setelah entri pertamamu',
        'Jika kamu memilih “Nanti”, Hari ini menawarkannya sekali lagi lewat kartu tenang setelah tiga hari dengan entri',
        'Di minggu pertama, Hari ini menunjukkan berapa hari lagi sampai pola pertama muncul',
      ],
    },
  },
  {
    version: '1.4.1',
    store: true,
    date: '2026-12-08',
    changes: {
      de: [
        'Die App bleibt beim Sichern mit vielen Fotos bedienbar und hängt nicht mehr',
        'Einblicke > Gesundheit zeigt Schlafenszeiten und Schlafphasen aus Health Connect',
        'Neu: Tage mit erhöhtem Ruhepuls und unter Zusammenhänge die Stimmung nach Schlafzeit, Schlafphasen und Ruhepuls',
        'Zusammenfassungen zählen Dauer-Skalen über Monat und Jahr zusammen',
        'Die automatische Sicherung wird auch fertig, wenn du die App gleich danach verlässt',
      ],
      en: [
        'The app stays responsive while backing up many photos and no longer freezes',
        'Insights > Health shows bedtimes and sleep stages from Health Connect',
        'New: days with a raised resting pulse, and under Connections your mood by bedtime, sleep stages and resting pulse',
        'Summaries add up duration scales over the month and year',
        'Automatic backup now finishes even when you leave the app right after an entry',
      ],
      es: [
        'La app sigue respondiendo al hacer copias con muchas fotos y ya no se congela',
        'Análisis > Salud muestra horarios de sueño y fases del sueño de Health Connect',
        'Nuevo: días con el pulso en reposo elevado y, en Relaciones, tu estado de ánimo según la hora de dormir, las fases del sueño y el pulso',
        'Los resúmenes suman las escalas de duración del mes y del año',
        'La copia automática termina aunque salgas de la app justo después de una entrada',
      ],
      pt: [
        'O app continua respondendo ao fazer backup com muitas fotos e não trava mais',
        'Análises > Saúde mostra horários de sono e fases do sono do Health Connect',
        'Novo: dias com pulso em repouso elevado e, em Relações, seu humor por horário de dormir, fases do sono e pulso',
        'Os resumos somam as escalas de duração do mês e do ano',
        'O backup automático termina mesmo se você sair do app logo após um registro',
      ],
      fr: [
        'L’app reste réactive pendant la sauvegarde de nombreuses photos et ne se fige plus',
        'Aperçus > Santé affiche les horaires et les phases de sommeil de Health Connect',
        'Nouveau : les jours avec un pouls au repos élevé et, dans Liens, ton humeur selon l’heure du coucher, les phases de sommeil et le pouls',
        'Les résumés additionnent les échelles de durée sur le mois et l’année',
        'La sauvegarde automatique se termine même si tu quittes l’app juste après une entrée',
      ],
      it: [
        'L’app resta reattiva durante il backup di molte foto e non si blocca più',
        'Analisi > Salute mostra orari e fasi del sonno da Health Connect',
        'Novità: i giorni con battito a riposo elevato e, in Relazioni, l’umore secondo l’ora di addormentamento, le fasi del sonno e il battito',
        'I riepiloghi sommano le scale di durata del mese e dell’anno',
        'Il backup automatico si completa anche se esci dall’app subito dopo una voce',
      ],
      nl: [
        'De app blijft bruikbaar tijdens een back-up met veel foto’s en loopt niet meer vast',
        'Inzichten > Gezondheid toont slaaptijden en slaapfasen uit Health Connect',
        'Nieuw: dagen met een verhoogde rusthartslag en onder Verbanden je stemming per bedtijd, slaapfasen en rusthartslag',
        'Samenvattingen tellen duurschalen over de maand en het jaar op',
        'De automatische back-up wordt ook afgemaakt als je de app direct na een invoer verlaat',
      ],
      pl: [
        'Aplikacja działa płynnie podczas tworzenia kopii z wieloma zdjęciami i już się nie zawiesza',
        'Wgląd > Zdrowie pokazuje pory snu i fazy snu z Health Connect',
        'Nowość: dni z podwyższonym tętnem spoczynkowym, a w Powiązaniach nastrój według pory zasypiania, faz snu i tętna',
        'Podsumowania sumują skale czasu trwania za miesiąc i rok',
        'Automatyczna kopia kończy się, nawet gdy zamkniesz aplikację zaraz po wpisie',
      ],
      tr: [
        'Uygulama çok sayıda fotoğrafı yedeklerken de akıcı kalır ve artık donmaz',
        'İçgörüler > Sağlık, Health Connect’ten uyku saatlerini ve uyku evrelerini gösterir',
        'Yeni: dinlenme nabzının yüksek olduğu günler ve Bağlantılar’da uyku saatine, uyku evrelerine ve nabza göre ruh halin',
        'Özetler süre ölçeklerini ay ve yıl boyunca toplar',
        'Otomatik yedekleme, bir kayıttan hemen sonra uygulamadan çıksan da tamamlanır',
      ],
      id: [
        'Aplikasi tetap responsif saat mencadangkan banyak foto dan tidak macet lagi',
        'Wawasan > Kesehatan menampilkan jam tidur dan fase tidur dari Health Connect',
        'Baru: hari dengan denyut istirahat tinggi, dan di Hubungan suasana hatimu menurut jam tidur, fase tidur, dan denyut',
        'Ringkasan menjumlahkan skala durasi selama sebulan dan setahun',
        'Pencadangan otomatis tetap selesai walau kamu langsung keluar dari aplikasi setelah membuat catatan',
      ],
    },
  },
  {
    version: '1.3.1',
    date: '2026-12-03',
    changes: {
      de: [
        'Einblicke > Gesundheit zeigt Schlafenszeiten und Schlafphasen aus Health Connect',
        'Neu: Tage mit erhöhtem Ruhepuls und unter Zusammenhänge die Stimmung nach Schlafzeit, Schlafphasen und Ruhepuls',
        'Zusammenfassungen zählen Dauer-Skalen über Monat und Jahr zusammen',
        'Wach im Bett zählt nicht mehr als Schlaf',
      ],
      en: [
        'Insights > Health shows bedtimes and sleep stages from Health Connect',
        'New: days with a raised resting pulse, and under Connections your mood by bedtime, sleep stages and resting pulse',
        'Summaries add up duration scales over the month and year',
        'Awake in bed no longer counts as sleep',
      ],
      es: [
        'Análisis > Salud muestra horarios de sueño y fases del sueño de Health Connect',
        'Nuevo: días con el pulso en reposo elevado y, en Relaciones, tu estado de ánimo según la hora de dormir, las fases del sueño y el pulso',
        'Los resúmenes suman las escalas de duración del mes y del año',
        'Estar despierto en la cama ya no cuenta como sueño',
      ],
      pt: [
        'Análises > Saúde mostra horários de sono e fases do sono do Health Connect',
        'Novo: dias com pulso em repouso elevado e, em Relações, seu humor por horário de dormir, fases do sono e pulso',
        'Os resumos somam as escalas de duração do mês e do ano',
        'Acordado na cama não conta mais como sono',
      ],
      fr: [
        'Aperçus > Santé affiche les horaires et les phases de sommeil de Health Connect',
        'Nouveau : les jours avec un pouls au repos élevé et, dans Liens, ton humeur selon l’heure du coucher, les phases de sommeil et le pouls',
        'Les résumés additionnent les échelles de durée sur le mois et l’année',
        'Être éveillé au lit ne compte plus comme du sommeil',
      ],
      it: [
        'Analisi > Salute mostra orari e fasi del sonno da Health Connect',
        'Novità: i giorni con battito a riposo elevato e, in Relazioni, l’umore secondo l’ora di addormentamento, le fasi del sonno e il battito',
        'I riepiloghi sommano le scale di durata del mese e dell’anno',
        'Sveglio a letto non conta più come sonno',
      ],
      nl: [
        'Inzichten > Gezondheid toont slaaptijden en slaapfasen uit Health Connect',
        'Nieuw: dagen met een verhoogde rusthartslag en onder Verbanden je stemming per bedtijd, slaapfasen en rusthartslag',
        'Samenvattingen tellen duurschalen over de maand en het jaar op',
        'Wakker in bed telt niet meer als slaap',
      ],
      pl: [
        'Wgląd > Zdrowie pokazuje pory snu i fazy snu z Health Connect',
        'Nowość: dni z podwyższonym tętnem spoczynkowym, a w Powiązaniach nastrój według pory zasypiania, faz snu i tętna',
        'Podsumowania sumują skale czasu trwania za miesiąc i rok',
        'Czuwanie w łóżku nie liczy się już jako sen',
      ],
      tr: [
        'İçgörüler > Sağlık, Health Connect’ten uyku saatlerini ve uyku evrelerini gösterir',
        'Yeni: dinlenme nabzının yüksek olduğu günler ve Bağlantılar’da uyku saatine, uyku evrelerine ve nabza göre ruh halin',
        'Özetler süre ölçeklerini ay ve yıl boyunca toplar',
        'Yatakta uyanık geçen süre artık uyku sayılmaz',
      ],
      id: [
        'Wawasan > Kesehatan menampilkan jam tidur dan fase tidur dari Health Connect',
        'Baru: hari dengan denyut istirahat tinggi, dan di Hubungan suasana hatimu menurut jam tidur, fase tidur, dan denyut',
        'Ringkasan menjumlahkan skala durasi selama sebulan dan setahun',
        'Terjaga di tempat tidur tidak lagi dihitung sebagai tidur',
      ],
    },
  },
  {
    version: '1.3.0',
    store: true,
    date: '2026-12-02',
    changes: {
      de: [
        'Skalen wie das Gewicht können den letzten Wert in neue Einträge übernehmen',
        'Die App startet schneller und ohne leeren Bildschirm',
        'Den letzten Import kannst du 30 Tage lang rückgängig machen',
        'Neu: Import aus Pixels, und Importe übernehmen jetzt auch Skalen und Gruppennamen',
        'Schalter reagieren auf die ganze Zeile, und große Schrift passt auch in Eingabefelder',
      ],
      en: [
        'Scales like weight can carry their last value over into new entries',
        'The app starts faster and without a blank screen',
        'You can undo your last import for 30 days',
        'New: import from Pixels, and imports now also bring over scales and group names',
        'Switches respond to the whole row, and large text also fits in input fields',
      ],
      es: [
        'Escalas como el peso pueden usar el último valor en nuevas entradas',
        'La app se abre más rápido y sin pantalla en blanco',
        'Puedes deshacer tu última importación durante 30 días',
        'Nuevo: importar desde Pixels, y las importaciones ahora también traen escalas y nombres de grupos',
        'Los interruptores responden en toda la fila y el texto grande cabe también en los campos',
      ],
      pt: [
        'Escalas como o peso podem usar o último valor em novos registros',
        'O app abre mais rápido e sem tela em branco',
        'Você pode desfazer sua última importação por 30 dias',
        'Novo: importar do Pixels, e as importações agora também trazem escalas e nomes de grupos',
        'Os interruptores respondem na linha inteira e o texto grande cabe também nos campos',
      ],
      fr: [
        'Les échelles comme le poids peuvent reprendre la dernière valeur dans les nouvelles entrées',
        "L'app démarre plus vite et sans écran vide",
        'Tu peux annuler ton dernier import pendant 30 jours',
        'Nouveau : import depuis Pixels, et les imports reprennent aussi les échelles et les noms de groupes',
        'Les interrupteurs réagissent sur toute la ligne et le grand texte tient aussi dans les champs',
      ],
      it: [
        "Scale come il peso possono riprendere l'ultimo valore nelle nuove voci",
        "L'app si avvia più in fretta e senza schermata vuota",
        "Puoi annullare l'ultima importazione per 30 giorni",
        'Novità: importazione da Pixels, e le importazioni ora includono anche scale e nomi dei gruppi',
        "Gli interruttori rispondono su tutta la riga e il testo grande entra anche nei campi",
      ],
      nl: [
        'Schalen zoals gewicht kunnen de laatste waarde overnemen in nieuwe registraties',
        'De app start sneller en zonder leeg scherm',
        'Je kunt je laatste import 30 dagen lang ongedaan maken',
        'Nieuw: importeren uit Pixels, en imports nemen nu ook schalen en groepsnamen over',
        'Schakelaars reageren op de hele rij en grote tekst past ook in invoervelden',
      ],
      pl: [
        'Skale takie jak waga mogą przenosić ostatnią wartość do nowych wpisów',
        'Aplikacja uruchamia się szybciej i bez pustego ekranu',
        'Ostatni import możesz cofnąć przez 30 dni',
        'Nowość: import z Pixels, a import przenosi teraz także skale i nazwy grup',
        'Przełączniki reagują na cały wiersz, a duży tekst mieści się też w polach',
      ],
      tr: [
        'Kilo gibi ölçekler son değeri yeni kayıtlara aktarabilir',
        'Uygulama daha hızlı ve boş ekran olmadan açılıyor',
        'Son içe aktarmayı 30 gün boyunca geri alabilirsin',
        'Yeni: Pixels’ten içe aktarma, içe aktarmalar artık ölçekleri ve grup adlarını da alıyor',
        'Anahtarlar tüm satıra dokununca çalışıyor, büyük yazı giriş alanlarına da sığıyor',
      ],
      id: [
        'Skala seperti berat badan bisa memakai nilai terakhir di catatan baru',
        'Aplikasi terbuka lebih cepat dan tanpa layar kosong',
        'Kamu bisa membatalkan impor terakhir selama 30 hari',
        'Baru: impor dari Pixels, dan impor kini juga membawa skala dan nama grup',
        'Sakelar merespons di seluruh baris, dan teks besar juga muat di kolom isian',
      ],
    },
  },
  {
    version: '1.2.2',
    date: '2026-12-01',
    changes: {
      de: [
        'Den letzten Import kannst du 30 Tage lang rückgängig machen',
        'Neu: Import aus Pixels-Sicherungen',
        'Importe aus anderen Apps übernehmen jetzt auch Skalen, Gruppennamen und formatierte Notizen',
      ],
      en: [
        'You can undo your last import for 30 days',
        'New: import from Pixels backups',
        'Imports from other apps now also bring over scales, group names and formatted notes',
      ],
      es: [
        'Puedes deshacer tu última importación durante 30 días',
        'Nuevo: importar copias de seguridad de Pixels',
        'Las importaciones de otras apps ahora también traen escalas, nombres de grupos y notas con formato',
      ],
      pt: [
        'Você pode desfazer sua última importação por 30 dias',
        'Novo: importar backups do Pixels',
        'Importações de outros apps agora também trazem escalas, nomes de grupos e notas formatadas',
      ],
      fr: [
        'Tu peux annuler ton dernier import pendant 30 jours',
        'Nouveau : import des sauvegardes Pixels',
        "Les imports depuis d'autres apps reprennent aussi les échelles, les noms de groupes et les notes formatées",
      ],
      it: [
        "Puoi annullare l'ultima importazione per 30 giorni",
        'Novità: importazione dei backup di Pixels',
        'Le importazioni da altre app ora includono anche scale, nomi dei gruppi e note formattate',
      ],
      nl: [
        'Je kunt je laatste import 30 dagen lang ongedaan maken',
        'Nieuw: importeren uit Pixels-back-ups',
        'Imports uit andere apps nemen nu ook schalen, groepsnamen en opgemaakte notities over',
      ],
      pl: [
        'Ostatni import możesz cofnąć przez 30 dni',
        'Nowość: import kopii zapasowych z Pixels',
        'Import z innych aplikacji przenosi teraz także skale, nazwy grup i sformatowane notatki',
      ],
      tr: [
        'Son içe aktarmayı 30 gün boyunca geri alabilirsin',
        'Yeni: Pixels yedeklerinden içe aktarma',
        'Diğer uygulamalardan içe aktarma artık ölçekleri, grup adlarını ve biçimlendirilmiş notları da alıyor',
      ],
      id: [
        'Kamu bisa membatalkan impor terakhir selama 30 hari',
        'Baru: impor dari cadangan Pixels',
        'Impor dari aplikasi lain kini juga membawa skala, nama grup, dan catatan berformat',
      ],
    },
  },
  {
    version: '1.2.1',
    date: '2026-12-01',
    changes: {
      de: ['Kleinere Korrekturen im Hintergrund'],
      en: ['Minor fixes in the background'],
      es: ['Pequeñas correcciones internas'],
      pt: ['Pequenas correções internas'],
      fr: ['Petites corrections en arrière-plan'],
      it: ['Piccole correzioni dietro le quinte'],
      nl: ['Kleine verbeteringen op de achtergrond'],
      pl: ['Drobne poprawki w tle'],
      tr: ['Arka planda küçük düzeltmeler'],
      id: ['Perbaikan kecil di latar belakang'],
    },
  },
  {
    version: '1.2.0',
    store: true,
    date: '2026-11-30',
    changes: {
      de: [
        'Selbstversuche: Nimm dir ein paar Wochen etwas vor und vergleiche davor, währenddessen und danach',
        'Zusammenfassungen nach jedem Monat und zum Jahresende, einzelne Karten lassen sich als Bild teilen',
        'Mehrere Einträge und Erinnerungen pro Tag, die Stimmung tippst du direkt in der Erinnerung an',
        'Automatische Sicherung in einen Ordner deiner Wahl und ein Bericht als PDF für Arzt oder Therapie',
        'Einblicke und Wendepunkte zeigen, was über deine üblichen Schwankungen hinausgeht',
      ],
      en: [
        'Self-experiments: commit to something for a few weeks and compare before, during and after',
        'Summaries after every month and at the end of the year, with single cards to share as an image',
        'Several entries and reminders per day, and you can tap your mood right in the reminder',
        'Automatic backup to a folder of your choice and a PDF report for your doctor or therapist',
        'Insights and turning points show what goes beyond your usual ups and downs',
      ],
      es: [
        'Autoexperimentos: proponte algo durante unas semanas y compara antes, durante y después',
        'Resúmenes después de cada mes y al final del año, con tarjetas sueltas para compartir como imagen',
        'Varias entradas y recordatorios al día, y puedes marcar tu ánimo directamente en el recordatorio',
        'Copia de seguridad automática en una carpeta que elijas y un informe PDF para tu médico o terapeuta',
        'Análisis y puntos de inflexión muestran lo que va más allá de tus altibajos habituales',
      ],
      pt: [
        'Autoexperimentos: proponha-se algo por algumas semanas e compare antes, durante e depois',
        'Resumos depois de cada mês e no fim do ano, com cartões avulsos para compartilhar como imagem',
        'Vários registros e lembretes por dia, e você marca seu humor direto no lembrete',
        'Backup automático em uma pasta à sua escolha e um relatório em PDF para seu médico ou terapeuta',
        'Análises e pontos de virada mostram o que vai além dos seus altos e baixos habituais',
      ],
      fr: [
        'Auto-expériences : engage-toi quelques semaines et compare avant, pendant et après',
        'Des bilans après chaque mois et en fin d’année, avec des cartes à partager en image',
        'Plusieurs entrées et rappels par jour, et tu indiques ton humeur directement dans le rappel',
        'Sauvegarde automatique dans un dossier de ton choix et un rapport PDF pour ton médecin ou thérapeute',
        'Les aperçus et les tournants montrent ce qui dépasse tes hauts et bas habituels',
      ],
      it: [
        'Autoesperimenti: prenditi un impegno per qualche settimana e confronta prima, durante e dopo',
        'Riepiloghi dopo ogni mese e a fine anno, con singole schede da condividere come immagine',
        'Più voci e promemoria al giorno, e puoi toccare il tuo umore direttamente nel promemoria',
        'Backup automatico in una cartella a tua scelta e un report PDF per il medico o il terapeuta',
        'Analisi e svolte mostrano cosa va oltre i tuoi soliti alti e bassi',
      ],
      nl: [
        'Zelfexperimenten: neem je een paar weken iets voor en vergelijk ervoor, tijdens en erna',
        'Overzichten na elke maand en aan het eind van het jaar, met losse kaarten om als afbeelding te delen',
        'Meerdere registraties en herinneringen per dag, en je tikt je stemming direct in de herinnering aan',
        'Automatische back-up naar een map naar keuze en een pdf-rapport voor je arts of therapeut',
        'Inzichten en keerpunten laten zien wat buiten je gebruikelijke schommelingen valt',
      ],
      pl: [
        'Eksperymenty na sobie: postanów coś na kilka tygodni i porównaj czas przed, w trakcie i po',
        'Podsumowania po każdym miesiącu i na koniec roku, z kartami do udostępnienia jako obraz',
        'Kilka wpisów i przypomnień dziennie, a nastrój zaznaczysz od razu w przypomnieniu',
        'Automatyczna kopia zapasowa w wybranym folderze i raport PDF dla lekarza lub terapeuty',
        'Wgląd i punkty zwrotne pokazują, co wykracza poza twoje zwykłe wahania',
      ],
      tr: [
        'Kişisel deneyler: Birkaç haftalığına bir şey dene ve öncesini, sırasını ve sonrasını karşılaştır',
        'Her aydan sonra ve yıl sonunda özetler, tek tek kartları görsel olarak paylaşabilirsin',
        'Günde birden fazla kayıt ve hatırlatıcı, ruh halini doğrudan hatırlatıcıda seçebilirsin',
        'Seçtiğin bir klasöre otomatik yedekleme ve doktorun ya da terapistin için PDF rapor',
        'İçgörüler ve dönüm noktaları, olağan iniş çıkışlarının ötesine geçeni gösterir',
      ],
      id: [
        'Eksperimen pribadi: tetapkan sesuatu selama beberapa minggu dan bandingkan sebelum, selama, dan sesudahnya',
        'Ringkasan setelah setiap bulan dan di akhir tahun, dengan kartu yang bisa dibagikan sebagai gambar',
        'Beberapa catatan dan pengingat per hari, dan kamu bisa memilih suasana hati langsung di pengingat',
        'Cadangan otomatis ke folder pilihanmu dan laporan PDF untuk dokter atau terapis',
        'Wawasan dan titik balik menunjukkan apa yang melampaui naik turunmu yang biasa',
      ],
    },
  },
  {
    version: '1.1.10',
    date: '2026-11-29',
    changes: {
      de: ['Für die Überblick-Karte stehen deine besten Tage zur Wahl, auch Tage ohne Foto'],
      en: ['For the overview card you can pick from your best days, including days without a photo'],
      es: ['Para la tarjeta de resumen puedes elegir entre tus mejores días, también días sin foto'],
      pt: ['Para o cartão de visão geral, você escolhe entre seus melhores dias, também dias sem foto'],
      fr: ['Pour la carte d’aperçu, tu choisis parmi tes meilleurs jours, même sans photo'],
      it: ['Per la scheda panoramica puoi scegliere tra i tuoi giorni migliori, anche senza foto'],
      nl: ['Voor de overzichtskaart kies je uit je beste dagen, ook dagen zonder foto'],
      pl: ['Na kartę przeglądu możesz wybrać spośród najlepszych dni, także bez zdjęcia'],
      tr: ['Genel bakış kartı için en iyi günlerin arasından seçebilirsin, fotoğrafsız günler de dahil'],
      id: ['Untuk kartu ikhtisar, kamu bisa memilih dari hari-hari terbaikmu, juga hari tanpa foto'],
    },
  },
  {
    version: '1.1.9',
    date: '2026-11-29',
    changes: {
      de: ['Die Überblick-Karte zeigt deinen besten Tag mit Foto, und du kannst einen anderen Tag auswählen'],
      en: ['The overview card shows your best day with a photo, and you can pick another day'],
      es: ['La tarjeta de resumen muestra tu mejor día con foto y puedes elegir otro día'],
      pt: ['O cartão de visão geral mostra seu melhor dia com foto, e você pode escolher outro dia'],
      fr: ['La carte d’aperçu montre ton meilleur jour avec photo, et tu peux choisir un autre jour'],
      it: ['La scheda panoramica mostra il tuo giorno migliore con foto e puoi sceglierne un altro'],
      nl: ['De overzichtskaart toont je beste dag met foto, en je kunt een andere dag kiezen'],
      pl: ['Karta przeglądu pokazuje twój najlepszy dzień ze zdjęciem, a możesz wybrać inny dzień'],
      tr: ['Genel bakış kartı fotoğraflı en iyi gününü gösterir, başka bir gün de seçebilirsin'],
      id: ['Kartu ikhtisar menampilkan hari terbaikmu dengan foto, dan kamu bisa memilih hari lain'],
    },
  },
  {
    version: '1.1.8',
    date: '2026-11-29',
    changes: {
      de: ['Beim Teilen einer Karte sind Notiz, Wörter, Aktivitäten und Foto gleich eingeschaltet, du kannst sie einzeln ausschalten', 'Der Farbverlauf im Überblick der Zusammenfassung füllt die ganze Fläche'],
      en: ['When you share a card, note, words, activities and photo are switched on right away, and you can turn each one off', 'The colour gradient in the summary overview fills the whole area'],
      es: ['Al compartir una tarjeta, la nota, las palabras, las actividades y la foto ya están activadas y puedes desactivarlas una a una', 'El degradado de color del resumen ocupa toda la superficie'],
      pt: ['Ao compartilhar um cartão, nota, palavras, atividades e foto já vêm ativados, e você pode desativar cada um', 'O degradê de cores na visão geral do resumo preenche toda a área'],
      fr: ['Quand tu partages une carte, la note, les mots, les activités et la photo sont activés d’emblée, tu peux les désactiver un par un', 'Le dégradé de couleurs de l’aperçu du bilan remplit toute la surface'],
      it: ['Quando condividi una scheda, nota, parole, attività e foto sono già attive e puoi disattivarle una per una', 'La sfumatura di colore nella panoramica del riepilogo riempie tutta l’area'],
      nl: ['Als je een kaart deelt, staan notitie, woorden, activiteiten en foto meteen aan en kun je ze een voor een uitzetten', 'Het kleurverloop in het overzicht vult het hele vlak'],
      pl: ['Przy udostępnianiu karty notatka, słowa, aktywności i zdjęcie są od razu włączone, każde możesz wyłączyć', 'Gradient kolorów w przeglądzie podsumowania wypełnia całą powierzchnię'],
      tr: ['Bir kartı paylaşırken not, kelimeler, etkinlikler ve fotoğraf baştan açıktır, her birini tek tek kapatabilirsin', 'Özetin genel bakışındaki renk geçişi tüm alanı doldurur'],
      id: ['Saat membagikan kartu, catatan, kata, aktivitas, dan foto langsung aktif, dan kamu bisa mematikannya satu per satu', 'Gradasi warna di ikhtisar ringkasan mengisi seluruh area'],
    },
  },
  {
    version: '1.1.7',
    date: '2026-11-29',
    changes: {
      de: ['Zusammenfassungen beginnen mit einem Überblick: große Zahlen, Tage über und unter deinem üblichen Bereich und der Vergleich mit dem Vormonat', 'Neuer Abschnitt mit deinen drei häufigsten Aktivitäten und Wörtern des Monats', 'Neue Überblick-Karte zum Teilen, die auch ohne Notizen, Namen und Fotos voll wirkt'],
      en: ['Summaries start with an overview: big numbers, days above and below your usual range and the comparison with the previous month', 'New section with your top three activities and words of the month', 'New overview card to share that looks full even without notes, names and photos'],
      es: ['Los resúmenes empiezan con una vista general: cifras grandes, días por encima y por debajo de tu rango habitual y la comparación con el mes anterior', 'Nueva sección con tus tres actividades y palabras más frecuentes del mes', 'Nueva tarjeta de vista general para compartir, completa incluso sin notas, nombres ni fotos'],
      pt: ['Os resumos começam com uma visão geral: números grandes, dias acima e abaixo da sua faixa habitual e a comparação com o mês anterior', 'Nova seção com suas três atividades e palavras mais frequentes do mês', 'Novo cartão de visão geral para compartilhar, completo mesmo sem notas, nomes e fotos'],
      fr: ['Les bilans commencent par une vue d’ensemble : grands chiffres, jours au-dessus et en dessous de ta plage habituelle et la comparaison avec le mois précédent', 'Nouvelle section avec tes trois activités et mots les plus fréquents du mois', 'Nouvelle carte de vue d’ensemble à partager, bien remplie même sans notes, noms ni photos'],
      it: ['I riepiloghi iniziano con una panoramica: numeri grandi, giorni sopra e sotto il tuo intervallo abituale e il confronto con il mese precedente', 'Nuova sezione con le tue tre attività e parole più frequenti del mese', 'Nuova scheda panoramica da condividere, piena anche senza note, nomi e foto'],
      nl: ['Overzichten beginnen met een samenvatting: grote cijfers, dagen boven en onder je gebruikelijke bereik en de vergelijking met de vorige maand', 'Nieuw onderdeel met je drie meest voorkomende activiteiten en woorden van de maand', 'Nieuwe overzichtskaart om te delen, ook vol zonder notities, namen en foto’s'],
      pl: ['Podsumowania zaczynają się od przeglądu: duże liczby, dni powyżej i poniżej Twojego zwykłego zakresu i porównanie z poprzednim miesiącem', 'Nowa sekcja z Twoimi trzema najczęstszymi aktywnościami i słowami miesiąca', 'Nowa karta przeglądu do udostępniania, pełna nawet bez notatek, nazw i zdjęć'],
      tr: ['Özetler bir genel bakışla başlar: büyük sayılar, olağan aralığının üstündeki ve altındaki günler ve önceki ayla karşılaştırma', 'Ayın en sık üç etkinliği ve kelimesiyle yeni bölüm', 'Notlar, adlar ve fotoğraflar olmadan da dolu görünen, paylaşılabilir yeni genel bakış kartı'],
      id: ['Ringkasan dimulai dengan ikhtisar: angka besar, hari di atas dan di bawah rentang biasamu, dan perbandingan dengan bulan sebelumnya', 'Bagian baru dengan tiga aktivitas dan kata tersering bulan ini', 'Kartu ikhtisar baru untuk dibagikan, tetap penuh tanpa catatan, nama, dan foto'],
    },
  },
  {
    version: '1.1.6',
    date: '2026-11-29',
    changes: {
      de: ['Vergleiche zeigen neben dem Schnitt auch die Tage über und unter deinem üblichen Bereich, in Zusammenfassungen, Trends, Wendepunkten, Selbstversuchen und im PDF-Bericht', 'Trends erscheinen auch, wenn der Schnitt gleich bleibt, aber sich die Tage außerhalb deines üblichen Bereichs verschieben'],
      en: ['Comparisons show the days above and below your usual range next to the average, in summaries, trends, turning points, self-experiments and the PDF report', 'Trends also appear when the average stays the same but the days outside your usual range shift'],
      es: ['Las comparaciones muestran, además de la media, los días por encima y por debajo de tu rango habitual, en resúmenes, tendencias, puntos de inflexión, experimentos y el informe PDF', 'Las tendencias también aparecen cuando la media no cambia pero sí los días fuera de tu rango habitual'],
      pt: ['As comparações mostram, além da média, os dias acima e abaixo da sua faixa habitual, em resumos, tendências, pontos de virada, experimentos e no relatório em PDF', 'As tendências também aparecem quando a média fica igual, mas os dias fora da sua faixa habitual mudam'],
      fr: ['Les comparaisons montrent, en plus de la moyenne, les jours au-dessus et en dessous de ta plage habituelle, dans les bilans, tendances, tournants, expériences et le rapport PDF', 'Les tendances apparaissent aussi quand la moyenne ne bouge pas mais que les jours hors de ta plage habituelle changent'],
      it: ['I confronti mostrano, oltre alla media, i giorni sopra e sotto il tuo intervallo abituale, in riepiloghi, tendenze, svolte, esperimenti e nel report PDF', 'Le tendenze compaiono anche quando la media resta uguale ma cambiano i giorni fuori dal tuo intervallo abituale'],
      nl: ['Vergelijkingen tonen naast het gemiddelde ook de dagen boven en onder je gebruikelijke bereik, in overzichten, trends, keerpunten, experimenten en het pdf-rapport', 'Trends verschijnen ook als het gemiddelde gelijk blijft maar de dagen buiten je gebruikelijke bereik verschuiven'],
      pl: ['Porównania pokazują obok średniej także dni powyżej i poniżej Twojego zwykłego zakresu, w podsumowaniach, trendach, punktach zwrotnych, eksperymentach i raporcie PDF', 'Trendy pojawiają się też wtedy, gdy średnia się nie zmienia, ale przesuwają się dni poza Twoim zwykłym zakresem'],
      tr: ['Karşılaştırmalar ortalamanın yanında olağan aralığının üstündeki ve altındaki günleri de gösterir: özetlerde, eğilimlerde, dönüm noktalarında, deneylerde ve PDF raporunda', 'Ortalama aynı kalsa da olağan aralığının dışındaki günler değişirse eğilimler yine görünür'],
      id: ['Perbandingan menampilkan hari di atas dan di bawah rentang biasamu di samping rata-rata, di ringkasan, tren, titik balik, eksperimen, dan laporan PDF', 'Tren juga muncul saat rata-rata tetap, tetapi hari di luar rentang biasamu bergeser'],
    },
  },
  {
    version: '1.1.5',
    date: '2026-11-29',
    changes: {
      de: ['Neu: Zusammenfassungen nach jedem Monat und zum Jahresende, mit deinen wichtigsten Tagen, unter „Mehr“ › „Tagebuch“', 'Einzelne Karten daraus lassen sich als Bild teilen, Notiz, Foto und Aktivitäten nur, wenn du sie einschaltest', 'Die Symbole sind beim Öffnen der App sofort da', 'Kürzere Hinweistexte in der ganzen App'],
      en: ['New: summaries after every month and at the end of the year, with your most important days, under “More” › “Diary”', 'You can share single cards from them as an image, with note, photo and activities only if you turn them on', 'Icons show up right away when you open the app', 'Shorter hint texts throughout the app'],
      es: ['Nuevo: resúmenes después de cada mes y al final del año, con tus días más importantes, en «Más» › «Diario»', 'Puedes compartir tarjetas sueltas como imagen, con nota, foto y actividades solo si las activas', 'Los iconos aparecen al instante al abrir la app', 'Textos de ayuda más cortos en toda la app'],
      pt: ['Novo: resumos depois de cada mês e no fim do ano, com seus dias mais importantes, em “Mais” › “Diário”', 'Você pode compartilhar cartões avulsos como imagem, com nota, foto e atividades só se você ativar', 'Os ícones aparecem na hora ao abrir o app', 'Textos de ajuda mais curtos em todo o app'],
      fr: ['Nouveau : des bilans après chaque mois et en fin d’année, avec tes jours les plus marquants, dans « Plus » › « Journal »', 'Tu peux partager des cartes en image, avec note, photo et activités seulement si tu les actives', 'Les icônes s’affichent tout de suite à l’ouverture de l’app', 'Des textes d’aide plus courts dans toute l’app'],
      it: ['Novità: riepiloghi dopo ogni mese e a fine anno, con i tuoi giorni più importanti, in «Altro» › «Diario»', 'Puoi condividere singole schede come immagine, con nota, foto e attività solo se le attivi', 'Le icone compaiono subito all’apertura dell’app', 'Testi di aiuto più brevi in tutta l’app'],
      nl: ['Nieuw: overzichten na elke maand en aan het eind van het jaar, met je belangrijkste dagen, onder ‘Meer’ › ‘Dagboek’', 'Losse kaarten kun je als afbeelding delen, met notitie, foto en activiteiten alleen als je ze aanzet', 'Pictogrammen staan er meteen als je de app opent', 'Kortere hulpteksten in de hele app'],
      pl: ['Nowość: podsumowania po każdym miesiącu i na koniec roku, z twoimi najważniejszymi dniami, w „Więcej” › „Dziennik”', 'Pojedyncze karty możesz udostępnić jako obraz, z notatką, zdjęciem i aktywnościami tylko po ich włączeniu', 'Ikony są widoczne od razu po otwarciu aplikacji', 'Krótsze teksty pomocy w całej aplikacji'],
      tr: ['Yeni: Her ayın ardından ve yıl sonunda en önemli günlerinle özetler, “Diğer” › “Günlük” altında', 'Tek tek kartları resim olarak paylaşabilirsin, not, fotoğraf ve etkinlikler yalnızca açarsan görünür', 'Uygulamayı açınca simgeler hemen görünür', 'Uygulamanın her yerinde daha kısa yardım metinleri'],
      id: ['Baru: ringkasan setelah setiap bulan dan di akhir tahun, dengan hari-hari terpentingmu, di “Lainnya” › “Buku harian”', 'Kartu satu per satu bisa dibagikan sebagai gambar, catatan, foto, dan aktivitas hanya jika kamu menyalakannya', 'Ikon langsung muncul saat aplikasi dibuka', 'Teks petunjuk lebih pendek di seluruh aplikasi'],
    },
  },
  {
    version: '1.1.4',
    date: '2026-11-29',
    changes: {
      de: ['Serie und Erfolge lassen sich in den Einstellungen ganz ausschalten', 'Nach einem Update zeigt die App kurz die wichtigsten Neuerungen'],
      en: ['Streak and awards can be turned off completely in the settings', 'After an update the app briefly shows the most important changes'],
      es: ['La racha y los logros se pueden desactivar por completo en los ajustes', 'Tras una actualización, la app muestra brevemente las novedades más importantes'],
      pt: ['Sequência e conquistas podem ser desativadas por completo nas configurações', 'Depois de uma atualização, o app mostra rapidamente as novidades mais importantes'],
      fr: ['La série et les succès peuvent être entièrement désactivés dans les réglages', 'Après une mise à jour, l’app montre brièvement les principales nouveautés'],
      it: ['Serie e traguardi si possono disattivare del tutto nelle impostazioni', 'Dopo un aggiornamento l’app mostra brevemente le novità più importanti'],
      nl: ['Reeks en beloningen kun je in de instellingen helemaal uitzetten', 'Na een update laat de app kort de belangrijkste wijzigingen zien'],
      pl: ['Serię i nagrody można całkowicie wyłączyć w ustawieniach', 'Po aktualizacji aplikacja krótko pokazuje najważniejsze nowości'],
      tr: ['Seri ve ödüller ayarlardan tamamen kapatılabilir', 'Bir güncellemeden sonra uygulama en önemli yenilikleri kısaca gösterir'],
      id: ['Beruntun dan penghargaan bisa dimatikan sepenuhnya di pengaturan', 'Setelah pembaruan, aplikasi menampilkan sebentar perubahan terpenting'],
    },
  },
  {
    version: '1.1.3',
    date: '2026-11-29',
    changes: {
      de: ['Hat ein Eintrag mehrere Fotos, wischst du in der Vollbildansicht nach links und rechts durch alle'],
      en: ['When an entry has several photos, swipe left and right in the full screen view to go through them all'],
      es: ['Si una entrada tiene varias fotos, desliza a izquierda y derecha en la vista a pantalla completa para verlas todas'],
      pt: ['Quando um registro tem várias fotos, deslize para a esquerda e a direita na tela cheia para ver todas'],
      fr: ['Quand une entrée contient plusieurs photos, balaie vers la gauche ou la droite en plein écran pour toutes les voir'],
      it: ['Se una voce ha più foto, scorri a sinistra e a destra a schermo intero per vederle tutte'],
      nl: ['Heeft een registratie meerdere foto’s, veeg dan in de volledige weergave naar links en rechts om ze allemaal te zien'],
      pl: ['Gdy wpis ma kilka zdjęć, przesuwaj w lewo i w prawo na pełnym ekranie, aby obejrzeć wszystkie'],
      tr: ['Bir kayıtta birden fazla fotoğraf varsa tam ekranda sola ve sağa kaydırarak hepsine bak'],
      id: ['Jika entri punya beberapa foto, geser ke kiri dan kanan di layar penuh untuk melihat semuanya'],
    },
  },
  {
    version: '1.1.2',
    date: '2026-11-28',
    changes: {
      de: [
        'Eine neue Aktivität im Eintrag wird auch gespeichert, wenn du neben die Tastatur oder auf Speichern tippst',
        'Langes Drücken auf eine Aktivität im Eintrag archiviert sie',
        'Die Frage zum Selbstversuch steht im Eintrag direkt unter den Stimmungen',
      ],
      en: [
        'A new activity in an entry is also saved when you tap beside the keyboard or on Save',
        'Press and hold an activity in an entry to archive it',
        'The self-experiment question now sits right below the moods in an entry',
      ],
      es: [
        'Una actividad nueva en la entrada también se guarda al tocar fuera del teclado o en Guardar',
        'Mantén pulsada una actividad en la entrada para archivarla',
        'La pregunta del autoexperimento aparece en la entrada justo debajo de los estados de ánimo',
      ],
      pt: [
        'Uma atividade nova no registro também é salva ao tocar fora do teclado ou em Salvar',
        'Toque e segure uma atividade no registro para arquivá-la',
        'A pergunta do autoexperimento aparece no registro logo abaixo dos humores',
      ],
      fr: [
        'Une nouvelle activité dans l’entrée est aussi enregistrée en touchant à côté du clavier ou sur Enregistrer',
        'Un appui long sur une activité dans l’entrée l’archive',
        'La question de l’auto-expérience apparaît dans l’entrée juste sous les humeurs',
      ],
      it: [
        'Una nuova attività nella voce viene salvata anche toccando fuori dalla tastiera o su Salva',
        'Tieni premuta un’attività nella voce per archiviarla',
        'La domanda dell’autoesperimento compare nella voce subito sotto gli umori',
      ],
      nl: [
        'Een nieuwe activiteit in een registratie wordt ook bewaard als je naast het toetsenbord of op Opslaan tikt',
        'Houd een activiteit in een registratie ingedrukt om hem te archiveren',
        'De vraag van het zelfexperiment staat in een registratie direct onder de stemmingen',
      ],
      pl: [
        'Nowa aktywność we wpisie zapisuje się też po dotknięciu obok klawiatury lub przycisku Zapisz',
        'Przytrzymaj aktywność we wpisie, aby ją zarchiwizować',
        'Pytanie eksperymentu na sobie jest we wpisie tuż pod nastrojami',
      ],
      tr: [
        'Kayıttaki yeni bir aktivite, klavyenin dışına veya Kaydet’e dokunduğunda da kaydedilir',
        'Kayıttaki bir aktiviteye basılı tutarak onu arşivle',
        'Kişisel deney sorusu kayıtta doğrudan ruh hallerinin altında',
      ],
      id: [
        'Aktivitas baru di entri juga tersimpan saat kamu mengetuk di luar keyboard atau Simpan',
        'Tekan lama aktivitas di entri untuk mengarsipkannya',
        'Pertanyaan eksperimen pribadi kini ada tepat di bawah suasana hati pada entri',
      ],
    },
  },
  {
    version: '1.1.1',
    date: '2026-11-28',
    changes: {
      de: [
        'Ein Eintrag kann jetzt bis zu zehn Fotos haben, mehrere lassen sich auf einmal auswählen',
        'Der Verlauf heißt jetzt „Verlauf und Suche“',
        'Diagramme zeigen beim Antippen die Werte an dieser Stelle',
        'Liniendiagramme lassen sich groß und quer anzeigen',
      ],
      en: [
        'An entry can now hold up to ten photos, and you can pick several at once',
        'History is now called “History and search”',
        'Tap a chart to see the values at that spot',
        'Line charts open large and sideways',
      ],
      es: [
        'Una entrada puede tener ahora hasta diez fotos y puedes elegir varias a la vez',
        'El historial ahora se llama «Historial y búsqueda»',
        'Toca un gráfico para ver los valores en ese punto',
        'Los gráficos de líneas se abren en grande y en horizontal',
      ],
      pt: [
        'Um registro agora pode ter até dez fotos, e dá para escolher várias de uma vez',
        'O histórico agora se chama “Histórico e busca”',
        'Toque em um gráfico para ver os valores naquele ponto',
        'Os gráficos de linha abrem em tamanho grande e na horizontal',
      ],
      fr: [
        'Une entrée peut désormais contenir jusqu’à dix photos, à choisir plusieurs à la fois',
        'L’historique s’appelle désormais « Historique et recherche »',
        'Touchez un graphique pour voir les valeurs à cet endroit',
        'Les graphiques en courbes s’ouvrent en grand et à l’horizontale',
      ],
      it: [
        'Una voce ora può avere fino a dieci foto e puoi sceglierne diverse insieme',
        'La cronologia ora si chiama «Cronologia e ricerca»',
        'Tocca un grafico per vedere i valori in quel punto',
        'I grafici a linee si aprono in grande e in orizzontale',
      ],
      nl: [
        'Een registratie kan nu tot tien foto’s hebben en je kiest er meerdere tegelijk',
        'Geschiedenis heet nu „Geschiedenis en zoeken”',
        'Tik op een grafiek om de waarden op die plek te zien',
        'Lijngrafieken openen groot en liggend',
      ],
      pl: [
        'Wpis może mieć teraz do dziesięciu zdjęć, a kilka wybierzesz naraz',
        'Historia nazywa się teraz „Historia i wyszukiwanie”',
        'Dotknij wykresu, aby zobaczyć wartości w tym miejscu',
        'Wykresy liniowe otwierają się w dużym widoku i poziomo',
      ],
      tr: [
        'Bir kayıt artık on fotoğrafa kadar içerebilir, birkaçını aynı anda seçebilirsin',
        'Geçmiş artık “Geçmiş ve arama” adını taşıyor',
        'Bir grafiğe dokunarak o noktadaki değerleri gör',
        'Çizgi grafikler büyük ve yatay açılır',
      ],
      id: [
        'Satu entri kini bisa berisi hingga sepuluh foto, dan beberapa bisa dipilih sekaligus',
        'Riwayat kini bernama “Riwayat dan pencarian”',
        'Ketuk grafik untuk melihat nilai di titik itu',
        'Grafik garis bisa dibuka besar dan mendatar',
      ],
    },
  },
  {
    version: '1.1.0',
    date: '2026-11-28',
    changes: {
      de: [
        'Selbstversuche: Nimm dir ein paar Wochen etwas vor und vergleiche deine Einträge davor und währenddessen',
        'Mehrere Einträge und Erinnerungen pro Tag, die Stimmung lässt sich direkt in der Erinnerung antippen',
        'Automatische Sicherung in einen selbst gewählten Ordner und ein Bericht als PDF für Arzt oder Therapie',
        'Zahl-Skalen mit Einheit und Nachkommastellen, etwa fürs Gewicht, und eine eigene Seite je Skala',
        'Neue Auswertungen zu Notizen: Wörter je Skala und eine Seite für jedes Wort',
      ],
      en: [
        'Self-experiments: take something on for a few weeks and Daylight puts your entries from before and during side by side',
        'Several entries and reminders per day, and you can tap your mood right in the reminder',
        'Automatic backup to a folder of your choice and a PDF report for your doctor or therapist',
        'Number scales with a unit and decimals, for example for weight, and a page of its own for every scale',
        'New insights on notes: words per scale and a page for every word',
      ],
      es: [
        'Autoexperimentos: proponte algo unas semanas y compara tus entradas de antes y de durante',
        'Varias entradas y recordatorios al día, y el estado de ánimo se puede tocar directamente en el recordatorio',
        'Copia de seguridad automática en una carpeta elegida y un informe en PDF para tu médico o terapeuta',
        'Escalas numéricas con unidad y decimales, como el peso, y una página para cada escala',
        'Nuevos análisis de las notas: palabras por escala y una página para cada palabra',
      ],
      pt: [
        'Autoexperimentos: proponha algo por algumas semanas e o Daylight coloca seus registros de antes e de durante lado a lado',
        'Vários registros e lembretes por dia, e o humor pode ser tocado direto no lembrete',
        'Backup automático em uma pasta escolhida e um relatório em PDF para seu médico ou terapeuta',
        'Escalas numéricas com unidade e casas decimais, por exemplo para o peso, e uma página própria para cada escala',
        'Novas análises das notas: palavras por escala e uma página para cada palavra',
      ],
      fr: [
        'Auto-expériences : fixe-toi un objectif pour quelques semaines, Daylight compare tes entrées d’avant et de pendant',
        'Plusieurs entrées et rappels par jour, et l’humeur se choisit directement dans le rappel',
        'Sauvegarde automatique dans un dossier de ton choix et un rapport PDF pour ton médecin ou ton thérapeute',
        'Échelles numériques avec unité et décimales, par exemple pour le poids, et une page pour chaque échelle',
        'Nouveaux aperçus des notes : mots par échelle et une page pour chaque mot',
      ],
      it: [
        'Autoesperimenti: prenditi un impegno per qualche settimana e Daylight mette a confronto le voci di prima e di durante',
        'Più voci e promemoria al giorno, e l’umore si tocca direttamente nel promemoria',
        'Backup automatico in una cartella a scelta e un report in PDF per il medico o il terapeuta',
        'Scale numeriche con unità e decimali, per esempio per il peso, e una pagina per ogni scala',
        'Nuove analisi delle note: parole per scala e una pagina per ogni parola',
      ],
      nl: [
        'Zelfexperimenten: neem je iets voor voor een paar weken en Daylight zet je notities van ervoor en tijdens naast elkaar',
        'Meerdere notities en herinneringen per dag, en je tikt je stemming direct in de herinnering aan',
        'Automatische back-up naar een map naar keuze en een pdf-verslag voor je arts of therapeut',
        'Getalschalen met eenheid en decimalen, bijvoorbeeld voor je gewicht, en een eigen pagina voor elke schaal',
        'Nieuwe inzichten in notities: woorden per schaal en een pagina voor elk woord',
      ],
      pl: [
        'Eksperymenty na sobie: postanów coś na kilka tygodni, a Daylight zestawi wpisy sprzed eksperymentu i z jego trwania',
        'Kilka wpisów i przypomnień dziennie, a nastrój można wybrać od razu w przypomnieniu',
        'Automatyczna kopia zapasowa w wybranym folderze i raport PDF dla lekarza lub terapeuty',
        'Skale liczbowe z jednostką i miejscami po przecinku, na przykład dla wagi, oraz osobna strona dla każdej skali',
        'Nowe analizy notatek: słowa według skali i strona dla każdego słowa',
      ],
      tr: [
        'Kişisel deneyler: birkaç haftalığına bir şey dene, Daylight öncesindeki ve sırasındaki kayıtlarını yan yana koyar',
        'Günde birden fazla kayıt ve hatırlatıcı, ruh halini doğrudan hatırlatıcıdan seçebilirsin',
        'Seçtiğin bir klasöre otomatik yedekleme ve doktorun ya da terapistin için PDF rapor',
        'Birim ve ondalıklı sayısal ölçekler, örneğin kilo için, ve her ölçek için ayrı bir sayfa',
        'Notlar için yeni içgörüler: ölçeğe göre kelimeler ve her kelime için bir sayfa',
      ],
      id: [
        'Eksperimen pribadi: coba sesuatu selama beberapa minggu dan Daylight menyandingkan catatanmu sebelum dan selama itu',
        'Beberapa catatan dan pengingat per hari, dan suasana hati bisa langsung diketuk di pengingat',
        'Cadangan otomatis ke folder pilihanmu dan laporan PDF untuk dokter atau terapis',
        'Skala angka dengan satuan dan desimal, misalnya untuk berat badan, dan halaman sendiri untuk tiap skala',
        'Wawasan baru tentang catatan: kata per skala dan halaman untuk tiap kata',
      ],
    },
  },
  {
    version: '1.0.41',
    store: true,
    date: '2026-11-25',
    storePoints: 5,
    storeIntro: {
      de: 'Das bisher größte Update von Daylight:',
      en: 'The biggest Daylight update so far:',
      es: 'La mayor actualización de Daylight hasta ahora:',
      pt: 'A maior atualização do Daylight até agora:',
      fr: 'La plus grande mise à jour de Daylight à ce jour :',
      it: 'Il più grande aggiornamento di Daylight finora:',
      nl: 'De grootste update van Daylight tot nu toe:',
      pl: 'Największa jak dotąd aktualizacja Daylight:',
      tr: 'Daylight\'ın bugüne kadarki en büyük güncellemesi:',
      id: 'Pembaruan Daylight terbesar sejauh ini:',
    },
    changes: {
      de: [
        'Vier Widgets für den Startbildschirm: Stimmung, Verlauf, Serie und Neuer Eintrag, mit einstellbarem Hintergrund und Farben',
        'Neues Erscheinungsbild unter „Mehr“: System, Hell oder Dunkel',
        'Daylight gibt es jetzt auch auf Niederländisch, Polnisch, Türkisch und Indonesisch',
        'Das Jahr in Pixeln lässt sich groß öffnen, als PNG speichern und teilen',
        'Unter „Über“ führen Links zur Website und zum Quellcode auf GitHub',
        'Auf Tablets steht die Beschriftung in der Tab-Leiste wieder sauber unter dem Symbol',
        'Mengenangaben stehen jetzt in allen Sprachen in der richtigen Form',
      ],
      en: [
        'Four home screen widgets: Mood, History, Streak and New entry, with adjustable background and colours',
        'New appearance setting under “More”: System, Light or Dark',
        'Daylight now speaks Dutch, Polish, Turkish and Indonesian',
        'The year in pixels opens full screen and can be saved as a PNG or shared',
        '“About” now links to the website and to the source code on GitHub',
        'On tablets the tab bar labels sit neatly below their icons again',
        'Counts now use the right grammatical form in every language',
      ],
      es: [
        'Cuatro widgets para la pantalla de inicio: Estado de ánimo, Historial, Racha y Nueva entrada, con fondo y colores ajustables',
        'Nueva apariencia en «Más»: Sistema, Claro u Oscuro',
        'Daylight ya está también en neerlandés, polaco, turco e indonesio',
        'El año en píxeles se abre a pantalla completa y se puede guardar como PNG o compartir',
        'En «Acerca de» hay enlaces a la web y al código fuente en GitHub',
        'En tabletas, los nombres de la barra de pestañas vuelven a quedar bien debajo de su icono',
        'Las cantidades usan ahora la forma gramatical correcta en todos los idiomas',
      ],
      pt: [
        'Quatro widgets para a tela inicial: Humor, Histórico, Sequência e Novo registro, com fundo e cores ajustáveis',
        'Nova aparência em “Mais”: Sistema, Claro ou Escuro',
        'O Daylight agora também está em holandês, polonês, turco e indonésio',
        'O ano em pixels abre em tela cheia e pode ser salvo como PNG ou compartilhado',
        'Em “Sobre” há links para o site e para o código-fonte no GitHub',
        'Em tablets, os nomes na barra de abas voltam a ficar certinhos abaixo do ícone',
        'As quantidades agora usam a forma gramatical certa em todos os idiomas',
      ],
      fr: [
        'Quatre widgets pour l’écran d’accueil : Humeur, Historique, Série et Nouvelle entrée, avec fond et couleurs réglables',
        'Nouvelle apparence dans « Plus » : Système, Clair ou Sombre',
        'Daylight parle désormais aussi néerlandais, polonais, turc et indonésien',
        'L’année en pixels s’ouvre en plein écran et peut être enregistrée en PNG ou partagée',
        'Dans « À propos », des liens mènent au site web et au code source sur GitHub',
        'Sur tablette, les libellés de la barre d’onglets sont de nouveau bien sous leur icône',
        'Les quantités prennent maintenant la bonne forme grammaticale dans toutes les langues',
      ],
      it: [
        'Quattro widget per la schermata Home: Umore, Cronologia, Serie e Nuova voce, con sfondo e colori regolabili',
        'Nuovo aspetto in “Altro”: Sistema, Chiaro o Scuro',
        'Daylight ora parla anche olandese, polacco, turco e indonesiano',
        'L’anno in pixel si apre a schermo intero e si può salvare come PNG o condividere',
        'In “Informazioni” ci sono i link al sito e al codice sorgente su GitHub',
        'Sui tablet le etichette della barra delle schede tornano ordinate sotto la loro icona',
        'Le quantità ora usano la forma grammaticale giusta in tutte le lingue',
      ],
      nl: [
        'Vier widgets voor het startscherm: Stemming, Verloop, Reeks en Nieuwe registratie, met instelbare achtergrond en kleuren',
        'Nieuwe weergave onder “Meer”: Systeem, Licht of Donker',
        'Daylight is er nu ook in het Nederlands, Pools, Turks en Indonesisch',
        'Het jaar in pixels opent schermvullend en kun je als PNG opslaan of delen',
        'Onder “Over” staan links naar de website en naar de broncode op GitHub',
        'Op tablets staan de labels in de tabbalk weer netjes onder hun icoon',
        'Aantallen staan nu in elke taal in de juiste vorm',
      ],
      pl: [
        'Cztery widżety na ekran główny: Nastrój, Historia, Seria i Nowy wpis, z regulowanym tłem i kolorami',
        'Nowy motyw w „Więcej”: Systemowy, Jasny lub Ciemny',
        'Daylight jest teraz także po niderlandzku, polsku, turecku i indonezyjsku',
        'Rok w pikselach otwiera się na pełnym ekranie i można go zapisać jako PNG lub udostępnić',
        'W „O aplikacji” są linki do strony i do kodu źródłowego na GitHubie',
        'Na tabletach podpisy na pasku kart znów stoją równo pod ikonami',
        'Liczebniki mają teraz we wszystkich językach poprawną formę',
      ],
      tr: [
        'Ana ekran için dört widget: Ruh hali, Geçmiş, Seri ve Yeni kayıt; arka planı ve renkleri ayarlanabilir',
        '“Diğer” altında yeni görünüm ayarı: Sistem, Açık veya Koyu',
        'Daylight artık Felemenkçe, Lehçe, Türkçe ve Endonezce de kullanılabiliyor',
        'Piksellerle yıl tam ekran açılıyor, PNG olarak kaydedilebiliyor veya paylaşılabiliyor',
        '“Hakkında” bölümünde web sitesine ve GitHub\'daki kaynak koda bağlantılar var',
        'Tabletlerde sekme çubuğundaki yazılar yine düzgünce simgelerin altında duruyor',
        'Sayılar artık her dilde doğru dil bilgisi biçimiyle yazılıyor',
      ],
      id: [
        'Empat widget untuk layar utama: Suasana hati, Riwayat, Runtutan, dan Entri baru, dengan latar dan warna yang bisa diatur',
        'Pengaturan tampilan baru di “Lainnya”: Sistem, Terang, atau Gelap',
        'Daylight kini juga tersedia dalam bahasa Belanda, Polandia, Turki, dan Indonesia',
        'Tahun dalam piksel bisa dibuka layar penuh, disimpan sebagai PNG, atau dibagikan',
        'Di “Tentang” ada tautan ke situs web dan ke kode sumber di GitHub',
        'Di tablet, label di bilah tab kembali rapi di bawah ikonnya',
        'Jumlah kini memakai bentuk tata bahasa yang tepat di semua bahasa',
      ],
    },
  },
  {
    version: '1.0.40',
    date: '2026-11-24',
    changes: {
      de: [
        'Nach einer Woche mit Einträgen bittet Daylight auf „Heute“ einmal um eine Bewertung im Play Store',
        'Unter „Mehr“ lässt sich Daylight jederzeit bewerten',
        'Im Eintrag lässt sich der Tag direkt als Wendepunkt markieren',
      ],
      en: [
        'After a week of entries, Daylight asks once on “Today” for a rating on the Play Store',
        'You can rate Daylight any time under “More”',
        'You can mark the day as a turning point right in the entry',
      ],
      es: [
        'Tras una semana de entradas, Daylight pide una vez en «Hoy» una valoración en Play Store',
        'En «Más» puedes valorar Daylight cuando quieras',
        'Desde la entrada puedes marcar el día como punto de inflexión',
      ],
      pt: [
        'Depois de uma semana de registros, o Daylight pede uma vez em “Hoje” uma avaliação na Play Store',
        'Em “Mais” você pode avaliar o Daylight a qualquer momento',
        'No registro você pode marcar o dia como ponto de virada',
      ],
      fr: [
        'Après une semaine d’entrées, Daylight demande une fois dans « Aujourd’hui » une note sur le Play Store',
        'Dans « Plus », tu peux noter Daylight à tout moment',
        'Depuis l’entrée, tu peux marquer le jour comme tournant',
      ],
      it: [
        'Dopo una settimana di voci, Daylight chiede una volta in “Oggi” una recensione sul Play Store',
        'In “Altro” puoi valutare Daylight in qualsiasi momento',
        'Dalla voce puoi segnare il giorno come svolta',
      ],
      nl: [
        'Na een week met registraties vraagt Daylight op “Vandaag” één keer om een beoordeling in de Play Store',
        'Onder “Meer” kun je Daylight op elk moment beoordelen',
        'In de registratie kun je de dag direct als keerpunt markeren',
      ],
      pl: [
        'Po tygodniu z wpisami Daylight jeden raz prosi w zakładce „Dziś” o ocenę w Play Store',
        'W „Więcej” możesz ocenić Daylight w każdej chwili',
        'We wpisie możesz od razu oznaczyć dzień jako punkt zwrotny',
      ],
      tr: [
        'Bir hafta kayıttan sonra Daylight, “Bugün” ekranında bir kez Play Store\'da değerlendirme ister',
        'Daylight\'ı istediğin zaman “Diğer” altından değerlendirebilirsin',
        'Günü doğrudan kayıt içinden dönüm noktası olarak işaretleyebilirsin',
      ],
      id: [
        'Setelah seminggu mencatat, Daylight sekali meminta ulasan di Play Store pada “Hari ini”',
        'Kamu bisa memberi nilai Daylight kapan saja di “Lainnya”',
        'Kamu bisa menandai hari sebagai titik balik langsung di entri',
      ],
    },
  },
  {
    version: '1.0.39',
    date: '2026-11-24',
    changes: {
      de: ['Daylight braucht keine Berechtigung mehr, Netzwerkverbindungen abzurufen'],
      en: ['Daylight no longer needs the permission to view network connections'],
      es: ['Daylight ya no necesita el permiso para ver las conexiones de red'],
      pt: ['O Daylight não precisa mais da permissão para ver as conexões de rede'],
      fr: ['Daylight n’a plus besoin de l’autorisation d’afficher les connexions réseau'],
      it: ['Daylight non ha più bisogno dell’autorizzazione per visualizzare le connessioni di rete'],
      nl: ['Daylight heeft geen toestemming meer nodig om netwerkverbindingen te bekijken'],
      pl: ['Daylight nie potrzebuje już uprawnienia do sprawdzania połączeń sieciowych'],
      tr: ['Daylight artık ağ bağlantılarını görme iznine ihtiyaç duymuyor'],
      id: ['Daylight tidak lagi butuh izin untuk melihat koneksi jaringan'],
    },
  },
  {
    version: '1.0.38',
    date: '2026-11-24',
    changes: {
      de: ['In den „Einblicken“ haben die Karten mehr Abstand zu Zeitraum und Skalenauswahl im festen Kopf'],
      en: ['In “Insights” the cards keep more distance from the period and scale picker in the fixed header'],
      es: ['En «Análisis» las tarjetas dejan más espacio bajo el período y la selección de escala de la cabecera fija'],
      pt: ['Em “Análises” os cartões ficam mais afastados do período e da escolha de escala no cabeçalho fixo'],
      fr: ['Dans « Aperçus », les cartes laissent plus d’espace sous la période et le choix d’échelle de l’en-tête fixe'],
      it: ['In «Analisi» le schede lasciano più spazio sotto il periodo e la scelta della scala nell’intestazione fissa'],
      nl: [
        'In “Inzichten” houden de kaarten meer afstand tot de periode- en schaalkeuze in de vaste kop',
      ],
      pl: ['W „Wgląd” karty mają większy odstęp od wyboru okresu i skali w stałym nagłówku'],
      tr: [
        '“İçgörüler” ekranında kartlar, sabit üst alandaki dönem ve ölçek seçiminden daha fazla aralıklı',
      ],
      id: [
        'Di “Wawasan”, kartu kini berjarak lebih lega dari pilihan periode dan skala di kepala yang tetap',
      ],
    },
  },
  {
    version: '1.0.37',
    date: '2026-11-24',
    changes: {
      de: [
        'Unter „Skalen“ wählst du die Skala oben im festen Kopf oder per Tipp auf ihre Kachel, und jede Karte nennt die gewählte Skala',
        'Karten zu Gesundheit und Gruppen nennen im Titel, was sie gerade zeigen, und Durchschnitte tragen ein Ø',
        'Kam abends der Hinweis auf einen guten Tag, steht er am Morgen als „Gute Aussichten für heute“ auf „Heute“',
        'Unter „Ausblick“ kannst du dir dafür morgens eine Benachrichtigung schicken lassen, die nichts verrät',
      ],
      en: [
        'Under “Scales” you pick the scale in the fixed header or by tapping its tile, and every card names the chosen scale',
        'Health and group cards name in their title what they show, and averages are marked as such',
        'If the hint about a good day came in the evening, “Today” shows it in the morning as “Good prospects for today”',
        'Under “Outlook” you can get a morning notification for it that gives nothing away',
      ],
      es: [
        'En «Escalas» eliges la escala en la cabecera fija o tocando su ficha, y cada tarjeta nombra la escala elegida',
        'Las tarjetas de salud y de grupos dicen en el título lo que muestran, y los promedios van marcados',
        'Si por la noche llegó el aviso de un buen día, «Hoy» lo muestra por la mañana como «Buenas perspectivas para hoy»',
        'En «Previsión» puedes recibir para ello un aviso por la mañana que no revela nada',
      ],
      pt: [
        'Em “Escalas” você escolhe a escala no cabeçalho fixo ou tocando no cartão dela, e cada cartão mostra a escala escolhida',
        'Os cartões de saúde e de grupos dizem no título o que mostram, e as médias vêm indicadas',
        'Se à noite veio o aviso de um bom dia, “Hoje” o mostra de manhã como “Boas perspectivas para hoje”',
        'Em “Previsão” você pode receber uma notificação de manhã para isso, sem revelar nada',
      ],
      fr: [
        'Dans « Échelles », tu choisis l’échelle dans l’en-tête fixe ou en touchant sa tuile, et chaque carte nomme l’échelle choisie',
        'Les cartes santé et groupes disent dans leur titre ce qu’elles montrent, et les moyennes sont signalées',
        'Si l’indication d’une bonne journée est venue le soir, « Aujourd’hui » l’affiche le matin sous « De belles perspectives pour aujourd’hui »',
        'Dans « Prévision », tu peux recevoir pour cela une notification le matin qui ne dévoile rien',
      ],
      it: [
        'In “Scale” scegli la scala nell’intestazione fissa o toccando la sua scheda, e ogni scheda indica la scala scelta',
        'Le schede su salute e gruppi dicono nel titolo cosa mostrano, e le medie sono segnalate',
        'Se la sera è arrivato l’avviso di una bella giornata, “Oggi” lo mostra al mattino come “Buone prospettive per oggi”',
        'In “Previsione” puoi ricevere una notifica al mattino che non rivela nulla',
      ],
      nl: [
        'Onder “Schalen” kies je de schaal bovenaan in de vaste kop of met een tik op de tegel, en elke kaart noemt de gekozen schaal',
        'Kaarten over gezondheid en groepen noemen in hun titel wat ze tonen, en gemiddelden zijn als zodanig gemarkeerd',
        'Kwam de hint over een goede dag \'s avonds, dan staat hij \'s ochtends als “Goede vooruitzichten voor vandaag” op “Vandaag”',
        'Onder “Vooruitblik” kun je daarvoor \'s ochtends een melding krijgen die niets verraadt',
      ],
      pl: [
        'W „Skale” wybierasz skalę w stałym nagłówku lub stuknięciem w jej kafelek, a każda karta podaje wybraną skalę',
        'Karty zdrowia i grup podają w tytule, co pokazują, a średnie są oznaczone jako średnie',
        'Jeśli wskazówka na dobry dzień pojawiła się wieczorem, rano zakładka „Dziś” pokazuje ją jako „Dobre widoki na dziś”',
        'W „Prognoza” możesz włączyć poranne powiadomienie o tym, które niczego nie zdradza',
      ],
      tr: [
        '“Ölçekler” altında ölçeği sabit üst alandan ya da kutucuğuna dokunarak seçersin, her kart seçili ölçeği belirtir',
        'Sağlık ve grup kartları başlıklarında neyi gösterdiklerini belirtir, ortalamalar da öyle işaretlenir',
        'İyi bir güne dair ipucu akşam geldiyse, “Bugün” onu sabah “Bugün için iyi beklentiler” olarak gösterir',
        '“Öngörü” altında bunun için hiçbir şey ele vermeyen bir sabah bildirimi alabilirsin',
      ],
      id: [
        'Di “Skala”, kamu memilih skala di kepala yang tetap atau dengan mengetuk kotaknya, dan setiap kartu menyebut skala yang dipilih',
        'Kartu kesehatan dan grup menyebut di judulnya apa yang sedang ditampilkan, dan rata-rata ditandai dengan jelas',
        'Jika petunjuk tentang hari yang baik muncul di malam hari, “Hari ini” menampilkannya di pagi hari sebagai “Prospek baik untuk hari ini”',
        'Di “Perkiraan”, kamu bisa mendapat notifikasi pagi untuk itu yang tidak membocorkan apa pun',
      ],
    },
  },
  {
    version: '1.0.36',
    date: '2026-11-24',
    changes: {
      de: [
        'Die neue Karte „Trends“ unter „Einblicke“ zeigt, wohin sich Stimmung, Skalen, Schlaf und Schritte in den letzten Wochen bewegen',
        'Ein kleiner Pfeil im Tagesstreifen markiert den Tag, der gut werden könnte',
        'Der Hinweis auf einen guten nächsten Tag ist klarer formuliert',
      ],
      en: [
        'The new “Trends” card under “Insights” shows where mood, scales, sleep and steps have been heading in recent weeks',
        'A small arrow in the day strip marks the day that could turn out well',
        'The hint about a good next day is worded more clearly',
      ],
      es: [
        'La nueva tarjeta «Tendencias» en «Análisis» muestra hacia dónde van el ánimo, las escalas, el sueño y los pasos en las últimas semanas',
        'Una pequeña flecha en la tira de días marca el día que podría salir bien',
        'El aviso de un buen día siguiente está redactado con más claridad',
      ],
      pt: [
        'O novo cartão “Tendências” em “Análises” mostra para onde humor, escalas, sono e passos estão indo nas últimas semanas',
        'Uma pequena seta na faixa de dias marca o dia que pode ser bom',
        'O aviso de um bom dia seguinte está escrito de forma mais clara',
      ],
      fr: [
        'La nouvelle carte « Tendances » dans « Aperçus » montre où vont l’humeur, les échelles, le sommeil et les pas ces dernières semaines',
        'Une petite flèche dans la bande des jours marque le jour qui pourrait être bon',
        'L’indication d’un bon lendemain est formulée plus clairement',
      ],
      it: [
        'La nuova scheda “Tendenze” in “Analisi” mostra dove vanno umore, scale, sonno e passi nelle ultime settimane',
        'Una piccola freccia nella striscia dei giorni segna il giorno che potrebbe andare bene',
        'L’avviso di un buon giorno successivo è formulato in modo più chiaro',
      ],
      nl: [
        'De nieuwe kaart “Trends” onder “Inzichten” toont waar stemming, schalen, slaap en stappen de laatste weken naartoe gaan',
        'Een klein pijltje in de dagstrook markeert de dag die goed kan worden',
        'De hint over een goede volgende dag is duidelijker verwoord',
      ],
      pl: [
        'Nowa karta „Tendencje” w „Wgląd” pokazuje, w którą stronę zmieniały się w ostatnich tygodniach nastrój, skale, sen i kroki',
        'Mała strzałka na pasku dni oznacza dzień, który może być dobry',
        'Wskazówka na dobry następny dzień jest sformułowana jaśniej',
      ],
      tr: [
        '“İçgörüler” altındaki yeni “Eğilimler” kartı, ruh hali, ölçekler, uyku ve adımların son haftalarda nereye gittiğini gösterir',
        'Gün şeridindeki küçük bir ok, iyi geçebilecek günü işaretler',
        'İyi bir sonraki güne dair ipucu daha anlaşılır yazıldı',
      ],
      id: [
        'Kartu baru “Tren” di “Wawasan” menunjukkan ke mana arah suasana hati, skala, tidur, dan langkah dalam beberapa minggu terakhir',
        'Panah kecil di strip hari menandai hari yang bisa jadi baik',
        'Petunjuk tentang hari berikutnya yang baik kini dirumuskan lebih jelas',
      ],
    },
  },
  {
    version: '1.0.35',
    date: '2026-11-23',
    changes: {
      de: [
        'Unter „Zusammenhänge“ siehst du, wie deine Skalen mit Stimmung, untereinander und mit deinem Körper zusammenhängen',
        'Nach deinem Eintrag zeigt „Heute“ ab und zu, wenn der nächste Tag bessere Chancen als sonst hat, gut zu werden',
        'Die Seite „Ausblick“ erklärt, wann dieser Hinweis kommt und wie oft er bisher zutraf',
      ],
      en: [
        'Under “Connections” you can see how your scales relate to mood, to each other and to your body',
        'After your entry, “Today” now and then shows when the next day has a better chance than usual to be good',
        'The “Outlook” page explains when this hint appears and how often it held so far',
      ],
      es: [
        'En «Relaciones» ves cómo se relacionan tus escalas con el ánimo, entre sí y con tu cuerpo',
        'Tras tu entrada, «Hoy» muestra de vez en cuando si el día siguiente tiene más probabilidades de ser bueno',
        'La página «Previsión» explica cuándo aparece este aviso y cuánto ha acertado',
      ],
      pt: [
        'Em “Relações” você vê como suas escalas se relacionam com o humor, entre si e com seu corpo',
        'Depois do seu registro, “Hoje” mostra de vez em quando se o dia seguinte tem mais chance de ser bom',
        'A página “Previsão” explica quando esse aviso aparece e quanto ele acertou até agora',
      ],
      fr: [
        'Dans « Liens », tu vois comment tes échelles se relient à l’humeur, entre elles et à ton corps',
        'Après ton entrée, « Aujourd’hui » indique parfois quand le lendemain a plus de chances d’être bon',
        'La page « Prévision » explique quand cet indice apparaît et à quel point il s’est vérifié',
      ],
      it: [
        'In «Relazioni» vedi come le tue scale si collegano all’umore, tra loro e al tuo corpo',
        'Dopo la tua voce, «Oggi» mostra ogni tanto se il giorno dopo ha più probabilità di essere buono',
        'La pagina «Previsione» spiega quando compare questo avviso e quanto ha indovinato finora',
      ],
      nl: [
        'Onder “Verbanden” zie je hoe je schalen samenhangen met je stemming, met elkaar en met je lichaam',
        'Na je registratie toont “Vandaag” af en toe wanneer de volgende dag een grotere kans dan gewoonlijk heeft om goed te worden',
        'De pagina “Vooruitblik” legt uit wanneer deze hint komt en hoe vaak hij tot nu toe klopte',
      ],
      pl: [
        'W „Powiązania” widzisz, jak Twoje skale wiążą się z nastrojem, ze sobą nawzajem i z Twoim ciałem',
        'Po Twoim wpisie zakładka „Dziś” od czasu do czasu pokazuje, że następny dzień ma większą niż zwykle szansę być dobry',
        'Strona „Prognoza” wyjaśnia, kiedy pojawia się ta wskazówka i jak często się dotąd sprawdzała',
      ],
      tr: [
        '“Bağlantılar” altında ölçeklerinin ruh haliyle, birbiriyle ve bedeninle nasıl ilişkili olduğunu görürsün',
        'Kaydından sonra “Bugün”, ertesi günün iyi geçme şansı normalden yüksekse zaman zaman bunu gösterir',
        '“Öngörü” sayfası bu ipucunun ne zaman geldiğini ve şimdiye kadar ne sıklıkla tuttuğunu açıklar',
      ],
      id: [
        'Di “Hubungan”, kamu bisa melihat bagaimana skalamu berkaitan dengan suasana hati, satu sama lain, dan tubuhmu',
        'Setelah kamu mencatat, “Hari ini” sesekali menunjukkan saat hari berikutnya punya peluang lebih baik dari biasanya untuk menjadi hari yang baik',
        'Halaman “Perkiraan” menjelaskan kapan petunjuk ini muncul dan seberapa sering petunjuk itu tepat sejauh ini',
      ],
    },
  },
  {
    version: '1.0.34',
    date: '2026-11-23',
    changes: {
      de: [
        'Die Einblicke haben einen eigenen Bereich „Skalen“ mit Verlauf, Wochentagen und der Stimmung je Wert',
        'Dort steht auch, welche Aktivitäten mit höheren oder niedrigeren Werten einhergehen und wie sich gute und schwierige Tage unterscheiden',
        'Die Seiten zu Aktivitäten und Stimmungen vergleichen deine Skalen mit den übrigen Tagen',
        'Eine neue Skala kann eine Dauer in Stunden und Minuten erfassen, etwa für Arbeit oder Lesen',
        'Unten im Eintrag führen zwei Zeilen direkt zu Aktivitäten und Skalen',
      ],
      en: [
        'Insights have their own “Scales” section with the course over time, weekdays and the mood for each value',
        'It also shows which activities go with higher or lower values and how good and hard days differ',
        'The pages for activities and moods compare your scales with all other days',
        'A new scale can record a duration in hours and minutes, for work or reading for example',
        'At the bottom of an entry, two rows lead straight to activities and scales',
      ],
      es: [
        'Los análisis tienen una sección «Escalas» con evolución, días de la semana y ánimo por valor',
        'Muestra qué actividades van con valores altos o bajos y cómo difieren los días buenos y difíciles',
        'Las páginas de actividades y estados de ánimo comparan tus escalas con el resto de días',
        'Una escala nueva puede registrar una duración en horas y minutos',
        'Al final de cada entrada, dos filas llevan directamente a actividades y escalas',
      ],
      pt: [
        'As análises têm uma seção própria “Escalas” com a evolução, os dias da semana e o humor para cada valor',
        'Lá também aparece quais atividades combinam com valores mais altos ou mais baixos e como os dias bons e difíceis se diferenciam',
        'As páginas de atividades e humores comparam suas escalas com os demais dias',
        'Uma escala nova pode registrar uma duração em horas e minutos, por exemplo para trabalho ou leitura',
        'No fim de cada registro, duas linhas levam direto para atividades e escalas',
      ],
      fr: [
        'Les aperçus ont une section « Échelles » avec l’évolution, les jours et l’humeur par valeur',
        'Elle montre les activités liées aux valeurs hautes ou basses et l’écart entre bons et mauvais jours',
        'Les pages des activités et des humeurs comparent tes échelles avec les autres jours',
        'Une nouvelle échelle peut enregistrer une durée en heures et minutes',
        'En bas d’une entrée, deux lignes mènent directement aux activités et aux échelles',
      ],
      it: [
        'Le analisi hanno una sezione propria «Scale» con l’andamento, i giorni della settimana e l’umore per ogni valore',
        'Lì si vede anche quali attività vanno con valori più alti o più bassi e in cosa differiscono i giorni buoni e difficili',
        'Le pagine di attività e umori confrontano le tue scale con gli altri giorni',
        'Una nuova scala può registrare una durata in ore e minuti, per esempio per il lavoro o la lettura',
        'In fondo a una voce, due righe portano direttamente ad attività e scale',
      ],
      nl: [
        'De inzichten hebben een eigen onderdeel “Schalen” met verloop, weekdagen en de stemming per waarde',
        'Daar staat ook welke activiteiten samengaan met hogere of lagere waarden en hoe goede en zware dagen verschillen',
        'De pagina\'s over activiteiten en stemmingen vergelijken je schalen met de overige dagen',
        'Een nieuwe schaal kan een duur in uren en minuten bijhouden, bijvoorbeeld voor werk of lezen',
        'Onderaan in de registratie leiden twee regels direct naar activiteiten en schalen',
      ],
      pl: [
        'Wgląd ma własną sekcję „Skale” z przebiegiem, dniami tygodnia i nastrojem dla każdej wartości',
        'Widać tam też, które aktywności idą w parze z wyższymi lub niższymi wartościami i czym różnią się dobre i trudne dni',
        'Strony aktywności i nastrojów porównują Twoje skale z pozostałymi dniami',
        'Nowa skala może zapisywać czas trwania w godzinach i minutach, na przykład pracy lub czytania',
        'Na dole wpisu dwa wiersze prowadzą prosto do aktywności i skal',
      ],
      tr: [
        'İçgörülerde seyir, haftanın günleri ve her değere göre ruh haliyle ayrı bir “Ölçekler” bölümü var',
        'Orada hangi aktivitelerin daha yüksek ya da düşük değerlerle birlikte geldiği ve iyi ile zor günlerin nasıl ayrıştığı da görünür',
        'Aktivite ve ruh hali sayfaları ölçeklerini diğer tüm günlerle karşılaştırır',
        'Yeni bir ölçek saat ve dakika olarak bir süre kaydedebilir, örneğin iş ya da okuma için',
        'Kaydın altındaki iki satır doğrudan aktivitelere ve ölçeklere götürür',
      ],
      id: [
        'Wawasan punya bagian “Skala” sendiri dengan perkembangan dari waktu ke waktu, hari dalam seminggu, dan suasana hati untuk setiap nilai',
        'Di sana juga terlihat aktivitas mana yang menyertai nilai lebih tinggi atau lebih rendah dan bagaimana hari baik dan hari berat berbeda',
        'Halaman aktivitas dan suasana hati membandingkan skalamu dengan hari-hari lainnya',
        'Skala baru bisa mencatat durasi dalam jam dan menit, misalnya untuk kerja atau membaca',
        'Di bagian bawah entri, dua baris langsung menuju aktivitas dan skala',
      ],
    },
  },
  {
    version: '1.0.33',
    date: '2026-11-17',
    changes: {
      de: [
        'Hintergrund und App-Symbol wechseln mit den Jahreszeiten und zu Festen wie Weihnachten oder Silvester',
        'Unter „Mehr“ lassen sich „Design zur Jahreszeit“ und „Designs zu Festen“ ausschalten',
        'Die tägliche Erinnerung kommt auf Wunsch jeden Abend, auch wenn der Tag schon einen Eintrag hat',
        'Unten im Eintrag führt ein kleiner Hinweis zu eigenen Skalen, Aktivitäten und Gruppen',
        'Die Erfolge zeigen den Weg zum nächsten Stern kurz als Bruch, etwa 27/30',
      ],
      en: [
        'The background and app icon change with the seasons and for holidays like Christmas or New Year’s Eve',
        'Under “More” you can turn off “Seasonal design” and “Festival designs”',
        'If you like, the daily reminder comes every evening, even when the day already has an entry',
        'A small note at the bottom of an entry leads to your own scales, activities and groups',
        'Awards show the way to the next star as a short fraction, like 27/30',
      ],
      es: [
        'El fondo y el icono de la app cambian con las estaciones y en fiestas como Navidad o Nochevieja',
        'En “Más” puedes desactivar “Diseño de temporada” y “Diseños de fiestas”',
        'Si quieres, el recordatorio diario llega cada tarde, aunque el día ya tenga una entrada',
        'Una pequeña nota al final de la entrada lleva a tus propias escalas, actividades y grupos',
        'Los logros muestran lo que falta para la siguiente estrella como fracción, por ejemplo 27/30',
      ],
      pt: [
        'O fundo e o ícone do app mudam com as estações e em datas como Natal ou Réveillon',
        'Em “Mais” dá para desligar “Design da estação” e “Designs de datas festivas”',
        'Se quiser, o lembrete diário aparece toda noite, mesmo quando o dia já tem um registro',
        'Uma pequena dica no fim do registro leva às suas próprias escalas, atividades e grupos',
        'As conquistas mostram o caminho até a próxima estrela como fração, por exemplo 27/30',
      ],
      fr: [
        'Le fond et l’icône de l’app changent avec les saisons et pour des fêtes comme Noël ou le Nouvel An',
        'Dans « Plus », tu peux désactiver « Design de saison » et « Designs des fêtes »',
        'Si tu veux, le rappel quotidien arrive chaque soir, même si la journée a déjà une entrée',
        'Une petite note en bas de l’entrée mène à tes propres échelles, activités et groupes',
        'Les succès affichent le chemin vers la prochaine étoile sous forme de fraction, comme 27/30',
      ],
      it: [
        'Lo sfondo e l’icona dell’app cambiano con le stagioni e per feste come Natale o Capodanno',
        'In “Altro” puoi disattivare “Design di stagione” e “Design delle feste”',
        'Se vuoi, il promemoria giornaliero arriva ogni sera, anche se il giorno ha già una voce',
        'Una piccola nota in fondo alla voce porta alle tue scale, attività e gruppi',
        'I traguardi mostrano quanto manca alla prossima stella come frazione, ad esempio 27/30',
      ],
      nl: [
        'Achtergrond en app-icoon wisselen met de seizoenen en bij feestdagen zoals Kerstmis of oudejaarsavond',
        'Onder “Meer” kun je “Seizoensdesign” en “Feestdagdesigns” uitzetten',
        'De dagelijkse herinnering komt als je wilt elke avond, ook als de dag al een registratie heeft',
        'Onderaan in de registratie leidt een kleine hint naar je eigen schalen, activiteiten en groepen',
        'De beloningen tonen de weg naar de volgende ster kort als breuk, bijvoorbeeld 27/30',
      ],
      pl: [
        'Tło i ikona aplikacji zmieniają się z porami roku i na święta, takie jak Boże Narodzenie czy sylwester',
        'W „Więcej” można wyłączyć „Wygląd sezonowy” i „Wygląd świąteczny”',
        'Jeśli chcesz, codzienne przypomnienie przychodzi każdego wieczoru, nawet gdy dzień ma już wpis',
        'Mała wskazówka na dole wpisu prowadzi do własnych skal, aktywności i grup',
        'Nagrody pokazują drogę do następnej gwiazdki krótko jako ułamek, na przykład 27/30',
      ],
      tr: [
        'Arka plan ve uygulama simgesi mevsimlerle ve Noel ya da yılbaşı gecesi gibi özel günlerde değişir',
        '“Diğer” altında “Mevsim tasarımı” ve “Özel gün tasarımları” kapatılabilir',
        'Günlük hatırlatıcı istersen, günün zaten bir kaydı olsa bile her akşam gelir',
        'Kaydın altındaki küçük bir not kendi ölçeklerine, aktivitelerine ve gruplarına götürür',
        'Ödüller sonraki yıldıza giden yolu 27/30 gibi kısa bir kesirle gösterir',
      ],
      id: [
        'Latar belakang dan ikon aplikasi berganti mengikuti musim dan hari raya seperti Natal atau malam Tahun Baru',
        'Di “Lainnya”, kamu bisa mematikan “Tampilan musiman” dan “Tampilan hari raya”',
        'Jika kamu mau, pengingat harian muncul setiap malam, meski hari itu sudah ada entri',
        'Catatan kecil di bagian bawah entri menuju skala, aktivitas, dan grup buatanmu sendiri',
        'Penghargaan menunjukkan jarak ke bintang berikutnya sebagai pecahan singkat, misalnya 27/30',
      ],
    },
  },
  {
    version: '1.0.32',
    date: '2026-10-25',
    changes: {
      de: ['Das App-Symbol trägt im Herbst Laub und Herbstfarben'],
      en: ['The app icon wears autumn leaves and colours for the season'],
      es: ['El icono de la app lleva hojas y colores de otoño'],
      pt: ['O ícone do app ganhou folhas e cores de outono'],
      fr: ['L\'icône de l\'app se pare de feuilles et de couleurs d\'automne'],
      it: ['L\'icona dell\'app si veste di foglie e colori autunnali'],
      nl: ['Het app-icoon draagt in de herfst bladeren en herfstkleuren'],
      pl: ['Jesienią ikona aplikacji nosi liście i jesienne kolory'],
      tr: ['Uygulama simgesi sonbaharda yapraklar ve sonbahar renkleriyle süslenir'],
      id: ['Ikon aplikasi memakai daun dan warna musim gugur'],
    },
  },
  {
    version: '1.0.31',
    date: '2026-10-25',
    changes: {
      de: [
        'Unter „Erfolge“ stehen die Erfolge, deren nächster Stern am nächsten ist, jetzt oben',
        'Der Pokal unter „Erfolge“ springt beim Öffnen ruhiger herein',
      ],
      en: [
        'Under “Awards” the awards whose next star is closest now come first',
        'The trophy under “Awards” appears more calmly when the page opens',
      ],
      es: [
        'En “Logros” aparecen primero los logros cuya próxima estrella está más cerca',
        'El trofeo de “Logros” aparece con más calma al abrir la página',
      ],
      pt: [
        'Em “Conquistas” aparecem primeiro as conquistas cuja próxima estrela está mais perto',
        'O troféu de “Conquistas” aparece com mais calma ao abrir a página',
      ],
      fr: [
        'Dans « Succès », les succès dont la prochaine étoile est la plus proche apparaissent en premier',
        'Le trophée de « Succès » apparaît plus calmement à l\'ouverture de la page',
      ],
      it: [
        'In “Traguardi” compaiono per primi i traguardi con la prossima stella più vicina',
        'Il trofeo di “Traguardi” appare con più calma quando si apre la pagina',
      ],
      nl: [
        'Onder “Beloningen” staan de beloningen waarvan de volgende ster het dichtstbij is nu bovenaan',
        'De beker onder “Beloningen” verschijnt rustiger bij het openen',
      ],
      pl: [
        'W „Nagrody” na górze są teraz nagrody, którym najmniej brakuje do następnej gwiazdki',
        'Puchar w „Nagrody” pojawia się spokojniej przy otwieraniu',
      ],
      tr: [
        '“Ödüller” altında sonraki yıldızı en yakın olan ödüller artık en üstte',
        '“Ödüller” altındaki kupa, sayfa açılırken daha sakin beliriyor',
      ],
      id: [
        'Di “Penghargaan”, penghargaan yang bintang berikutnya paling dekat kini ada di atas',
        'Piala di “Penghargaan” muncul lebih tenang saat halaman dibuka',
      ],
    },
  },
  {
    version: '1.0.30',
    date: '2026-10-25',
    changes: {
      de: [
        'Jeder Erfolg zeigt groß, wie viel bis zum nächsten Stern noch fehlt',
        'Unter „Erfolge“ steht oben, welcher Stern als Nächstes in Reichweite ist, ein Tipp springt hin',
        'Die Seite „Erfolge“ ist bunter, mit Pokal, goldenem Fortschrittsbalken und Sternen je Bereich',
      ],
      en: [
        'Every award shows in large numbers how much is still missing for the next star',
        'The top of “Awards” shows the next star within reach, a tap jumps to it',
        'The “Awards” page is more colourful, with a trophy, a golden progress bar and stars per section',
      ],
      es: [
        'Cada logro muestra en grande cuánto falta para la próxima estrella',
        'Arriba en “Logros” aparece la próxima estrella a tu alcance, un toque te lleva a ella',
        'La página “Logros” tiene más color, con trofeo, barra de progreso dorada y estrellas por sección',
      ],
      pt: [
        'Cada conquista mostra em destaque quanto falta para a próxima estrela',
        'No topo de “Conquistas” aparece a próxima estrela ao seu alcance, um toque leva até ela',
        'A página “Conquistas” ficou mais colorida, com troféu, barra de progresso dourada e estrelas por seção',
      ],
      fr: [
        'Chaque succès affiche en grand ce qu’il manque pour la prochaine étoile',
        'En haut de « Succès », la prochaine étoile à portée de main s’affiche, un appui y mène',
        'La page « Succès » est plus colorée, avec un trophée, une barre de progression dorée et les étoiles par section',
      ],
      it: [
        'Ogni traguardo mostra in grande quanto manca alla prossima stella',
        'In cima a “Traguardi” compare la prossima stella a portata di mano, un tocco ti ci porta',
        'La pagina “Traguardi” è più colorata, con trofeo, barra di avanzamento dorata e stelle per sezione',
      ],
      nl: [
        'Elke beloning toont groot hoeveel er nog ontbreekt tot de volgende ster',
        'Bovenaan bij “Beloningen” staat welke ster als volgende binnen bereik is, een tik springt ernaartoe',
        'De pagina “Beloningen” is kleurrijker, met een beker, een gouden voortgangsbalk en sterren per onderdeel',
      ],
      pl: [
        'Każda nagroda pokazuje dużymi cyframi, ile jeszcze brakuje do następnej gwiazdki',
        'Na górze „Nagrody” widać, która gwiazdka jest najbliżej, a stuknięcie do niej przenosi',
        'Strona „Nagrody” jest bardziej kolorowa, z pucharem, złotym paskiem postępu i gwiazdkami dla każdej sekcji',
      ],
      tr: [
        'Her ödül, sonraki yıldıza ne kadar kaldığını büyük rakamlarla gösterir',
        '“Ödüller” sayfasının üstü ulaşılabilecek sonraki yıldızı gösterir, bir dokunuş oraya götürür',
        '“Ödüller” sayfası daha renkli: kupa, altın renkli ilerleme çubuğu ve her bölüm için yıldızlar',
      ],
      id: [
        'Setiap penghargaan menunjukkan dengan angka besar berapa yang masih kurang untuk bintang berikutnya',
        'Bagian atas “Penghargaan” menunjukkan bintang berikutnya yang sudah dekat, satu ketukan langsung menuju ke sana',
        'Halaman “Penghargaan” lebih berwarna, dengan piala, bilah kemajuan emas, dan bintang per bagian',
      ],
    },
  },
  {
    version: '1.0.29',
    date: '2026-10-16',
    changes: {
      de: [
        'Daylight gibt es jetzt auch auf Spanisch, Portugiesisch, Französisch und Italienisch, umschalten lässt sich unter „Mehr“ bei „Sprache“',
        'Der Hinweis „Reden hilft“ nennt die Krisenhotline deines Landes statt immer die deutsche',
        'Kurze Beschriftungen wie Wochentage werden nicht mehr abgeschnitten',
      ],
      en: [
        'Daylight is now also available in Spanish, Portuguese, French and Italian, switch under “More” at “Language”',
        'The “Talking helps” note names the crisis line of your country instead of always the German one',
        'Short labels like weekdays are no longer cut off',
      ],
      es: [
        'Daylight ya está disponible en español, portugués, francés e italiano, cámbialo en “Más”, apartado “Idioma”',
        'El aviso “Hablar ayuda” muestra la línea de crisis de tu país en lugar de siempre la alemana',
        'Las etiquetas cortas, como los días de la semana, ya no se cortan',
      ],
      pt: [
        'O Daylight agora também está em espanhol, português, francês e italiano, troque em “Mais”, na seção “Idioma”',
        'O aviso “Conversar ajuda” mostra a linha de apoio do seu país em vez de sempre a alemã',
        'Rótulos curtos, como os dias da semana, não aparecem mais cortados',
      ],
      fr: [
        'Daylight existe maintenant aussi en espagnol, portugais, français et italien, à choisir dans « Plus », rubrique « Langue »',
        'La remarque « Parler aide » indique la ligne d\'écoute de ton pays au lieu de toujours celle d\'Allemagne',
        'Les libellés courts comme les jours de la semaine ne sont plus coupés',
      ],
      it: [
        'Daylight ora è disponibile anche in spagnolo, portoghese, francese e italiano, cambia lingua in “Altro” alla voce “Lingua”',
        'L\'avviso “Parlarne aiuta” indica la linea di ascolto del tuo paese invece di quella tedesca',
        'Le etichette brevi come i giorni della settimana non vengono più tagliate',
      ],
      nl: [
        'Daylight is nu ook beschikbaar in het Spaans, Portugees, Frans en Italiaans, wisselen kan onder “Meer” bij “Taal”',
        'De hint “Praten helpt” noemt de hulplijn van jouw land in plaats van altijd de Duitse',
        'Korte labels zoals weekdagen worden niet meer afgekapt',
      ],
      pl: [
        'Daylight jest teraz dostępny także po hiszpańsku, portugalsku, francusku i włosku, język zmienisz w „Więcej” w sekcji „Język”',
        'Informacja „Rozmowa pomaga” podaje telefon wsparcia w Twoim kraju zamiast zawsze niemieckiego',
        'Krótkie etykiety, takie jak dni tygodnia, nie są już ucinane',
      ],
      tr: [
        'Daylight artık İspanyolca, Portekizce, Fransızca ve İtalyanca olarak da kullanılabilir, “Diğer” altında “Dil” bölümünden değiştirebilirsin',
        '“Konuşmak iyi gelir” notu her zaman Almanya\'dakini değil, ülkendeki kriz hattını gösterir',
        'Haftanın günleri gibi kısa etiketler artık kesilmiyor',
      ],
      id: [
        'Daylight kini juga tersedia dalam bahasa Spanyol, Portugis, Prancis, dan Italia, ganti di “Lainnya” pada “Bahasa”',
        'Pesan “Bercerita bisa membantu” menyebut layanan krisis di negaramu, tidak lagi selalu layanan Jerman',
        'Label pendek seperti nama hari tidak lagi terpotong',
      ],
    },
  },
  {
    version: '1.0.28',
    date: '2026-10-15',
    changes: {
      de: ['Beim Einrichten eines neuen Handys kopiert Android dein Tagebuch nicht mehr mit, es zieht nur über deine eigene Sicherung um'],
      en: ['When you set up a new phone, Android no longer copies your journal, it only moves over with your own backup'],
    },
  },
  {
    version: '1.0.27',
    date: '2026-10-15',
    changes: {
      de: [
        'Doppeltes Tippen auf Speichern legt keinen Eintrag mehr doppelt an, und angefangene Einträge gehen nicht mehr verloren',
        'Der Import ordnet eigene Stimmungen richtig zu und behält Einträge, die nur ähnlich aussehen',
        'Schritte und Training von heute zählen in den Auswertungen erst, wenn der Tag vorbei ist',
        'Erinnerungen kommen nach einem Wechsel der Zeitzone zur richtigen Uhrzeit',
        'Die App-Sperre fragt nach Fotoauswahl, Teilen oder Berechtigungen nicht mehr erneut',
      ],
      en: [
        'Tapping Save twice no longer creates a duplicate entry, and unfinished entries are no longer lost',
        'Import maps your own moods correctly and keeps entries that only look alike',
        'Today\'s steps and exercise count in Insights only once the day is over',
        'Reminders arrive at the right time after a time zone change',
        'The app lock no longer asks again after picking a photo, sharing or granting a permission',
      ],
    },
  },
  {
    version: '1.0.26',
    date: '2026-10-13',
    changes: {
      de: [
        '„Heute“ zeigt, wie viele Tage in Folge du einträgst, und feiert alle 10, 50 und 200 Tage',
        'Fehlt ein Tag, holt Nachtragen deine Serie zurück, eine Karte führt durch die fehlenden Tage',
        'Fehlt gestern noch ein Eintrag, erinnert dich die App am nächsten Morgen, ein Tipp darauf öffnet gleich den richtigen Tag',
        'Beim ersten Start fragt die App, ob sie dich abends erinnern soll',
        'Ein Tipp auf einen neuen Erfolg springt direkt zu seiner Karte',
      ],
      en: [
        'Today shows how many days in a row you have logged and celebrates every 10, 50 and 200 days',
        'If a day is missing, filling it in brings your streak back, and a card walks you through the missing days',
        'If yesterday has no entry yet, the app reminds you the next morning, and tapping the reminder opens the right day',
        'On first launch the app asks whether it should remind you in the evening',
        'Tapping a new award jumps straight to its card',
      ],
    },
  },
  {
    version: '1.0.25',
    date: '2026-10-08',
    changes: {
      de: [
        'Nach einem Sprachwechsel zeigen Tagesstreifen und Datum unter „Heute“ sofort die neue Sprache',
        'Die App ist deutlich kleiner und braucht weniger Speicher',
      ],
      en: [
        'After switching the language, the day strip and date on Today show the new language right away',
        'The app is noticeably smaller and takes up less storage',
      ],
    },
  },
  {
    version: '1.0.24',
    date: '2026-10-07',
    changes: {
      de: [
        'Wendepunkte: Markiere bis zu vier Tage im Jahr, die etwas verändert haben, und vergleiche die Zeit davor mit der danach',
        'Wendepunkte stehen im Verlauf, als Fähnchen im Kalender und als Linie im Stimmungsverlauf',
        'Neuer Erfolg für Wendepunkte, und die Stufen bei den Wörtern in sieben Tagen sind leichter erreichbar',
      ],
      en: [
        'Turning points: mark up to four days a year that changed something and compare the time before with the time after',
        'Turning points show up in History, as a flag in the calendar and as a line in the mood chart',
        'New award for turning points, and the tiers for words in seven days are easier to reach',
      ],
    },
  },
  {
    version: '1.0.23',
    date: '2026-10-03',
    changes: {
      de: [
        'Neuer Tab Erfolge mit Sternen fürs Dranbleiben, von Bronze bis zum schimmernden fünften Stern',
        'Neue Sterne meldet eine kurze Nachricht oben, ein Tipp öffnet die Erfolge',
        'Der Verlauf ist jetzt unter Mehr zu finden',
        'Gesundheitsdaten können auf Wunsch mit in die Sicherung',
      ],
      en: [
        'New Awards tab with stars for keeping at it, from bronze to a shimmering fifth star',
        'A short message at the top announces new stars, a tap opens Awards',
        'History now lives under More',
        'Health data can go into the backup if you want',
      ],
    },
  },
  {
    version: '1.0.22',
    date: '2026-10-03',
    changes: {
      de: ['Kleinere Korrekturen im Hintergrund'],
      en: ['Minor fixes in the background'],
    },
  },
  {
    version: '1.0.21',
    date: '2026-10-03',
    changes: {
      de: ['Überarbeitete Texte in der Updatehistorie'],
      en: ['Revised wording in the update history'],
    },
  },
  {
    version: '1.0.20',
    date: '2026-10-03',
    changes: {
      de: ['Beim ersten Start bringt jede Gruppe schon ein paar Aktivitäten mit, auf Deutsch oder Englisch'],
      en: ['On first start, every group already comes with a few activities, in English or German'],
    },
  },
  {
    version: '1.0.19',
    date: '2026-10-01',
    changes: {
      de: ['Beim Bearbeiten eines Tages legt das Plus in jeder Gruppe direkt eine neue Aktivität an', 'Viele neue Icons für Aktivitäten und Stimmungen zur Auswahl'],
      en: ['When editing a day, the plus in each group adds a new activity right away', 'Many new icons to choose from for activities and moods'],
    },
  },
  {
    version: '1.0.18',
    date: '2026-10-01',
    changes: {
      de: ['Beim ersten Start wählt die App Deutsch, wenn das Gerät auf Deutsch steht, sonst Englisch'],
      en: ['On first launch the app picks German if the device is set to German, otherwise English'],
    },
  },
  {
    version: '1.0.17',
    date: '2026-09-30',
    changes: {
      de: [
        '„Beispieldaten laden“ erzeugt ein Jahr auf Englisch, wenn die App auf Englisch eingestellt ist',
        'Beim Import englischer Dateien landen weitere Aktivitäten bei den passenden Standardaktivitäten',
      ],
      en: [
        '“Load sample data” creates a year in English when the app is set to English',
        'Importing English files matches more activities to the built-in ones',
      ],
    },
  },
  {
    version: '1.0.16',
    date: '2026-09-30',
    changes: {
      de: ['Erinnerungen kommen ohne Google-Dienste aus, die App enthält kein Firebase mehr'],
      en: ['Reminders work without Google services, the app no longer contains Firebase'],
    },
  },
  {
    version: '1.0.15',
    date: '2026-09-30',
    changes: {
      de: ['Die Updatehistorie gibt es jetzt auch auf Englisch'],
      en: ['The update history is now also available in English'],
    },
  },
  {
    version: '1.0.14',
    date: '2026-09-30',
    changes: {
      de: [
        'Daylight gibt es jetzt auch auf Englisch, umschalten lässt sich unter „Mehr“ bei „Sprache“',
        'Datum und Zahlen erscheinen passend zur gewählten Sprache',
        'Englische Dateien landen beim Import in den passenden Gruppen',
        'Neue Tagebücher starten mit eigenen Stimmungsnamen, die schwächste Stufe heißt jetzt „Mies“',
      ],
      en: [
        'Daylight is now also available in English, switch under “More” at “Language”',
        'Dates and numbers follow the chosen language',
        'English files land in the matching groups when imported',
        'New journals start with Daylight\'s own mood names: Great, Good, Okay, Bad and Awful',
      ],
    },
  },
  {
    version: '1.0.13',
    date: '2026-09-30',
    changes: {
      de: [
        'Daylight ist jetzt freie Software, Lizenz und Quellcode stehen unter „Über“',
        'Neuer Signaturschlüssel: vor dem Update eine Sicherung teilen, die alte App deinstallieren und die Sicherung danach wieder einspielen',
      ],
      en: [
        'Daylight is now free software, license and source code are under “About”',
        'New signing key: before updating, share a backup, uninstall the old app and restore the backup afterwards',
      ],
    },
  },
  {
    version: '1.0.12',
    date: '2026-09-28',
    changes: {
      de: [
        'Fotos in der Vollansicht lassen sich mit zwei Fingern oder per Doppeltipp vergrößern und im Zoom verschieben',
      ],
      en: [
        'Photos in full view can be zoomed with two fingers or a double tap and moved around while zoomed',
      ],
    },
  },
  {
    version: '1.0.11',
    date: '2026-09-28',
    changes: {
      de: [
        'Kleinere Korrekturen im Hintergrund',
      ],
      en: [
        'Minor fixes in the background',
      ],
    },
  },
  {
    version: '1.0.10',
    date: '2026-09-27',
    changes: {
      de: [
        'Ein Eintrag im Verlauf öffnet seinen Tag, bearbeitet wird von dort aus',
        'Heute ist aufgeräumt: ohne die Karte „Die nächsten Tage“ und ohne den Hinweis zum Schlaf',
      ],
      en: [
        'An entry in History opens its day, editing starts from there',
        'Today is tidier: without the “Next days” card and without the sleep note',
      ],
    },
  },
  {
    version: '1.0.9',
    date: '2026-09-27',
    changes: {
      de: [
        'Der Rückblick auf Heute zeigt die Fotos der Tage, ein Tipp öffnet sie groß',
      ],
      en: [
        'The look back on Today shows the photos of those days, a tap opens them full size',
      ],
    },
  },
  {
    version: '1.0.8',
    date: '2026-09-27',
    changes: {
      de: [
        'Zurück wechselt auf Android zum zuletzt geöffneten Tab, die App schließt sich erst auf Heute',
      ],
      en: [
        'Back on Android switches to the last opened tab, the app only closes on Today',
      ],
    },
  },
  {
    version: '1.0.7',
    date: '2026-09-27',
    changes: {
      de: [
        'Einblicke sind in Bereiche aufgeteilt: Stimmung, Muster, Aktivitäten, Gesundheit, Zusammenhänge und Notizen',
        'Gesundheit zeigt Verlauf, Wochentage, Ziele mit Serien und Bestwerte für Schlaf, Schritte, Ruhepuls und Training',
        'Zusammenhänge vergleichen gute und schwierige Tage und zeigen, wie Schlaf und Bewegung mit der Stimmung zusammengehen',
        'Aktivitäten lassen sich mit Schlaf in der Nacht danach, Schritten, Ruhepuls und Training vergleichen',
      ],
      en: [
        'Insights are split into sections: Mood, Patterns, Activities, Health, Connections and Notes',
        'Health shows trends, weekdays, goals with streaks and records for sleep, steps, resting heart rate and exercise',
        'Connections compare good and hard days and show how sleep and exercise go along with mood',
        'Activities can be compared with sleep the night after, steps, resting heart rate and exercise',
      ],
    },
  },
  {
    version: '1.0.6',
    date: '2026-09-27',
    changes: {
      de: [
        'Heute zeigt Schlaf, Schritte, Training und Ruhepuls des gewählten Tages',
        'Im Verlauf steht an jedem Eintrag eine kurze Zeile mit Schlaf, Schritten und Training',
      ],
      en: [
        'Today shows sleep, steps, exercise and resting heart rate of the selected day',
        'In History, every entry has a short line with sleep, steps and exercise',
      ],
    },
  },
  {
    version: '1.0.5',
    date: '2026-09-27',
    changes: {
      de: [
        'Schritte, Schlaf, Ruhepuls und Training kommen aus Health Connect, etwa von Samsung Health und der Galaxy Watch',
        'Abgeglichen wird beim Öffnen der App und rückwirkend bis zum ersten Eintrag, ein kleiner Kreis oben rechts zeigt es an',
        'Einblicke zeigen die Stimmung nach Schlaf, Schritten und Training',
        'Daylight liest nur und schreibt nichts nach Health Connect, die Gesundheitsdaten lassen sich jederzeit trennen und löschen',
      ],
      en: [
        'Steps, sleep, resting heart rate and exercise come from Health Connect, for example from Samsung Health and the Galaxy Watch',
        'Syncing happens when the app opens and goes back to the first entry, a small circle at the top right shows it',
        'Insights show mood by sleep, steps and exercise',
        'Daylight only reads and writes nothing to Health Connect, the health data can be disconnected and deleted at any time',
      ],
    },
  },
  {
    version: '1.0.4',
    date: '2026-09-27',
    changes: {
      de: [
        'Jeder Eintrag kann ein Foto haben, zu sehen in Heute, im Verlauf und groß per Tipp',
        'Sicherungen aus anderen Stimmungstagebüchern lassen sich importieren und bringen die Fotos zu vorhandenen Einträgen mit',
        'Mit Fotos ist die Sicherung eine ZIP-Datei, die alles wiederherstellt',
        'Kräftigere Farben mit blauem Akzent, der Kalender liegt auf einer weißen Fläche',
      ],
      en: [
        'Every entry can have a photo, shown on Today, in History and full size with a tap',
        'Backups from other mood journals can be imported and bring the photos to existing entries',
        'With photos, the backup is a ZIP file that restores everything',
        'Stronger colours with a blue accent, the calendar sits on a white surface',
      ],
    },
  },
  {
    version: '1.0.3',
    date: '2026-09-27',
    changes: {
      de: [
        'Neues Logo: ein Wellenring mit zwölf Stunden und einer Spirale, deren Sonne auf den Abend zeigt',
        'Das Logo liegt blass im Hintergrund jeder Seite, Karten lassen es leicht durchscheinen',
        'Sperrbildschirm, Über und die tägliche Erinnerung zeigen das Logo',
      ],
      en: [
        'New logo: a wave ring with twelve hours and a spiral whose sun points to the evening',
        'The logo lies faintly in the background of every page, cards let it show through slightly',
        'The lock screen, About and the daily reminder show the logo',
      ],
    },
  },
  {
    version: '1.0.2',
    date: '2026-09-26',
    changes: {
      de: [
        'Pro Tag gibt es einen Eintrag, ein weiterer Tipp auf den Tag öffnet den vorhandenen',
        'Einträge haben keinen Titel mehr, ein alter Titel steht als erste Zeile in der Notiz',
        'Beim Schreiben der Notiz rutscht der Text über die Tastatur',
        'Heute zeigt einen Rückblick auf den Tag vor einer Woche, einem Monat, sechs Monaten und einem Jahr',
        'Die Stimmung Ok ist jetzt gelb statt blau',
      ],
      en: [
        'There is one entry per day, another tap on the day opens the existing one',
        'Entries no longer have a title, an old title becomes the first line of the note',
        'While writing the note, the text moves above the keyboard',
        'Today shows a look back at the day a week, a month, six months and a year ago',
        'The mood Ok is now yellow instead of blue',
      ],
    },
  },
  {
    version: '1.0.1',
    date: '2026-09-26',
    changes: {
      de: [
        'Die App-Sperre fragt nach dem Entsperren mit der Geräte-PIN nicht gleich wieder',
        'Erinnerungen werden sauber neu gestellt, auch wenn kurz nacheinander etwas passiert',
        'Einblicke: längste Folge in voller Länge, Wörter nur aus Tagen mit Notiz, übliche Uhrzeit auch nach Mitternacht, Zahlen richtig gerundet',
        'Unter Mehr lässt sich wählen, ob die Woche am Montag oder am Sonntag beginnt',
        'Der Screenreader nennt am Hinweis auf die Telefonseelsorge ihren Namen',
      ],
      en: [
        'The app lock no longer asks again right after unlocking with the device PIN',
        'Reminders are rescheduled cleanly, even when several things happen in quick succession',
        'Insights: longest streak in full length, words only from days with a note, usual time also after midnight, numbers rounded correctly',
        'Under More you can choose whether the week starts on Monday or Sunday',
        'The screen reader names the TelefonSeelsorge on its note',
      ],
    },
  },
  {
    version: '1.0.0',
    date: '2026-09-26',
    changes: {
      de: [
        'Erste Version: Exporte aus anderen Stimmungstagebüchern lassen sich vollständig importieren',
        'Einträge mit Stimmung, Aktivitäten, Skalen und Notiz erfassen, auf Heute durch die Tage wischen',
        'Kalender mit Stimmungsfarbe und Symbol je Tag, Verlauf mit Suche und Filtern',
        'Stimmungen, Aktivitäten, Gruppen und Skalen verwalten, sortieren und zusammenführen',
        'Einblicke über 30 Tage, 90 Tage, ein Jahr oder alles: Verlauf, Verteilung, Jahr in Pixeln, Wochentage, Monate, Schwankung und Serien',
        'Aktivitäten im Vergleich: Stimmung mit und ohne, am Folgetag, oft zusammen, vor schwierigen Tagen, je Gruppe',
        'Häufige Wörter in Notizen und Umfang des Tagebuchs, alles nur auf dem Gerät berechnet',
        'Eigene Seite je Aktivität und je Stimmung',
        'Ausblick auf die nächsten sieben Tage, nur wo er bisher genauer war als „immer die häufigste Stimmung“, sonst Wochentage und Gewohntes',
        'Aktivitäten für künftige Tage planen, der Kalender zeigt sie an',
        'Tägliche Erinnerung zur gewählten Uhrzeit, die an Tagen mit Eintrag entfällt',
        'App-Sperre mit der Entsperrung des Geräts, Bildschirmfotos und Vorschau gesperrt',
        'Hinweis auf eine Sicherung nach 60 Tagen, ruhiger Hinweis auf die Telefonseelsorge nach vielen schweren Tagen',
        'Sicherung als JSON und Export als CSV',
        'Beispieldaten zum Ausprobieren',
      ],
      en: [
        'First version: exports from other mood journals can be imported completely',
        'Record entries with mood, activities, scales and note, swipe through the days on Today',
        'Calendar with mood colour and icon per day, History with search and filters',
        'Manage, sort and merge moods, activities, groups and scales',
        'Insights over 30 days, 90 days, a year or all: trend, distribution, year in pixels, weekdays, months, swings and streaks',
        'Activities compared: mood with and without, on the next day, often together, before hard days, per group',
        'Frequent words in notes and scope of the journal, all calculated only on the device',
        'A page for each activity and each mood',
        'Outlook on the next seven days, only where it was more accurate so far than “always the most frequent mood”, otherwise weekdays and habits',
        'Plan activities for future days, the calendar shows them',
        'Daily reminder at the chosen time, skipped on days with an entry',
        'App lock using the device unlock, screenshots and preview blocked',
        'Note about a backup after 60 days, quiet note about the TelefonSeelsorge after many hard days',
        'Backup as JSON and export as CSV',
        'Sample data to try things out',
      ],
    },
  },
];
