// Text of the Help page in every interface language: groups of [id, title, HTML, page to open with «Show me»].
// A link to one text: help/install.
const HELP = {
  en: [
    [
      'Every day',
      [
        [
          'day',
          'How to study each day',
          '<p>On <b>Today</b> tap <b>Start</b> at the bottom. The app chooses what is best to do now, and after each part it offers the next one. You can also choose yourself:</p><ul><li><b>Daily review</b>: words you could forget soon. The first time you listen and choose the meaning, later you write the word or remember it from a card.</li><li><b>Learn new words</b>: meet two or three words, choose their meanings and build them from letters. After a right answer the next word comes by itself, or tap to go on at once. After a mistake you see the word again and the question comes back later. After three mistakes with the same word it is left for tomorrow, so a lesson never goes on forever. You can leave at any time and go on from the same place. To start the lesson again or take other words, tap “Learn new words”. On the card of a new word, <b>I already know it</b> marks it as known, and <b>Skip</b> only moves it to the end of the list.</li><li><b>Speed review</b>: a game with words you have started. It goes on until you lose 3 lives or answer all your words, and you get less and less time. It does not replace the daily review.</li><li><b>Difficult words</b>: extra practice with the words that gave you trouble.</li></ul><p>The first two are your daily plan, the others are extra. 20 to 25 minutes a day is enough. No time? Give 10 answers and the day still counts.</p>',
          'today',
        ],
        [
          'plan',
          'Choose what and how much to learn',
          '<p>In ⚙️ <b>Settings</b> open <b>Learning goals</b>. There you choose the levels and topics of your new words, how many you learn a day, how many are in one lesson, and how many days a week you study.</p><p>Every new word comes back about 8 times, so 6 new words a day later mean about 50 answers in the daily review. If it is too much, learn fewer new words for a while.</p><p>When you remember almost everything, the app offers more new words a day. When many words are forgotten or waiting, it offers fewer. Nothing changes until you agree.</p>',
          'goals',
        ],
        [
          'why',
          'Why words come back',
          '<p>You remember a word best if you review it just before you would forget it. So after a lesson the word comes back in a few days, then after one or two weeks, then after a month or more. Each right answer makes the break longer.</p><p>If you forget a word, it comes back in the same lesson and again tomorrow. That is normal: words you had to work for stay longer.</p><p><b>Long-term memory</b> in Progress shows how many words you still remember after three weeks without them. This number tells you more than the number of words you have started.</p>',
        ],
        [
          'miss',
          'If you missed some days',
          "<p>You lose nothing. The words simply wait for you in the daily review.</p><p>If many of them are waiting, the app asks you to review first and learn new ones later. Don't try to do everything in one evening: stop when you are tired and go on tomorrow.</p>",
        ],
        [
          'check',
          'The quick check',
          "<p>Choose “I know it” only if you remember the meaning at once and can use the word in a sentence. If you are not sure, choose “I don't know it”.</p><p>A word you marked as known comes up once in your reviews, to make sure you really remember it. If you do, you are done with it. If not, you learn it like the others. In <b>Learning goals</b> you can choose to keep reviewing these words or never see them. Marked a word by mistake? Tap “Learn this word” on its page.</p><p>You can check more words at any time with “What do I know?” in Learning goals or on a topic page. You can stop whenever you like and your answers are saved.</p>",
        ],
      ],
    ],
    [
      'Words',
      [
        [
          'buttons',
          'Buttons on the cards',
          "<ul><li><b>I remember / I don't remember</b>: be honest, because this decides when you see the word again.</li><li><b>Too easy</b>: the word comes back much later.</li><li><b>Hint</b>: shows one more letter, but the word comes back sooner.</li><li><b>The speaker</b> next to a word or a sentence plays it. Tap again to hear it slowly: the icon turns into a turtle.</li><li><b>Back</b>: tapped the wrong button? This returns to the question before, as if you had not answered. In lessons and reviews you can go back up to ten steps.</li><li><b>My answer was right</b>: counts your typed answer. You can tick a box to accept it from now on.</li></ul><p>A word you forgot comes back in the same lesson and again tomorrow.</p><p>On a computer you can use the keyboard: the small number on an answer is its key, Space turns a card over, and Enter goes on.</p>",
        ],
        [
          'mine',
          'My words',
          '<p>In <b>Progress</b>, under “My words”, tap <b>See all my words</b> to see every word you have started. The plant shows how long you should remember it:</p><ul><li><b>Seed</b>: the lesson is not finished.</li><li><b>Sprout</b>: a few days.</li><li><b>Stem</b>: about a week or longer.</li><li><b>Bud</b>: about two weeks or longer.</li><li><b>Flower</b>: three weeks or longer. The word is learned.</li></ul><p>Right answers in the daily review make the plant grow. If you forget a word, the plant gets smaller, but by no more than two stages. Words you knew before have a check mark.</p>',
          'mine',
        ],
        [
          'statuses',
          'What New, Learning, Learned and Active mean',
          '<ul><li><b>New</b>: you have not started it.</li><li><b>Learning</b>: you see it often.</li><li><b>Learned</b>: you remember it for 3 weeks or longer, or knew it from the start.</li><li><b>Active</b>: you used it in your diary.</li></ul><p>Some words have two cards because they have different meanings, for example <b>right</b>: “correct” and “something the law lets you do”. The second meaning comes at least a week after the first.</p><p>A word becomes <b>Difficult</b> if you make two or more mistakes with it in a lesson, or forget it on two different days. Practice it in “Difficult words” on Today, or write about yourself with it in your diary. After the first right review it is no longer difficult. If you forgot it twice, it needs three right reviews in a row.</p>',
        ],
        [
          'topics',
          'Topics and word lists',
          '<p>In <b>Words</b> you can open any topic, read its words, look through the cards, or add it to your topics. Every word has a level from A1 to B2. Tap <b>Levels</b> to see the words by level.</p><p><b>All words</b> has search and filters. “Hide translations” helps you test yourself with a list. Tap <b>PDF</b> to print the words you found or send them to someone.</p>',
          'words',
        ],
        [
          'verbs',
          'Verb forms',
          "<p>Verbs like go – went – gone don't follow the rules, so their forms have to be remembered. They are on the cards of these verbs and in <b>Words</b>, <b>Verb forms</b>.</p><p>In the practice you first choose the right form, and after two right answers you write it. A verb you know well comes back after more and more days. This practice is separate from the daily review, so do it when you have time. Ten answers count as a day of study.</p><p>For all other verbs, <b>-ed rules</b> shows how to write the past: stop – stopped, study – studied.</p>",
          'verbs',
        ],
        [
          'courses',
          'Courses and your own words',
          '<p>The words are in courses. You begin with the starter course. Three more are ready, and you turn them on in <b>Learning goals</b>: <b>Everyday English</b> has phrases for real situations, such as meeting people, a café or a trip. <b>Work and Study</b> is for those who know most A2 words: choose only what you need, for example job interviews, emails, IT or university. <b>IELTS Academic</b> is for you when you know most B1 words or prepare for the exam. You can also add your own: open ⚙️ <b>Settings</b>, then <b>Manage courses</b>, and tap “Import words”.</p><ul><li>Choose an Excel or CSV file, paste a list, or open a course that someone shared with you. Only the word and its translation are needed.</li><li>Only have the words? The import page writes a prompt for ChatGPT, Claude or another AI. Paste its answer back and check every word before you save.</li><li>In ⚙️ <b>Settings</b> open <b>Learning goals</b> and tick the courses you want to learn. New words come from each of them in turn.</li><li>A word that is in two courses with the same translation is learned once. On its page you can choose to learn it separately.</li><li><b>Manage courses</b> is the place to rename, export or delete a course. An exported course has only words, so you can share it.</li></ul><p>You can change any course:</p><ul><li>The + button in Words adds one word. It is also on the page of a course.</li><li><b>Edit</b> and <b>Delete</b> are on the page of each word. An edited word has a button that shows the original.</li><li><b>Select</b> in a list lets you move or delete many words.</li><li><b>Edit the topic</b> is on the page of a topic.</li></ul><p>The original course is always kept, so you can go back to it. Your changes are only on this device. Export the course after big ones.</p>',
          'courses',
        ],
      ],
    ],
    [
      'Sounds and diary',
      [
        [
          'sounds',
          'Sounds and pronunciation',
          '<p><b>Sounds</b> has the alphabet, a chart of all the sounds and pages with the main rules. You do not need to read them in order: look something up when a word surprises you. A few times a week do 10 questions in Practice. Once a month, record yourself on the same topic and compare the recordings.</p><p>If a question in Practice is wrong, tap “Something is wrong here” after your answer. You can choose the right answer or hide the question.</p><p>No sound? Turn off silent mode on the iPhone, then use <b>Sound check</b> in Settings ⚙️.</p>',
          'sounds',
        ],
        [
          'diary',
          'The diary',
          '<p>The diary is for you. Write about your day, a film or your plans, as much and as often as you like. Nobody corrects it.</p><p>No ideas? Tap “Give me an idea” for a small task: use a few of your words, describe something, write a list, answer a message or imagine a situation. The task is saved together with your note. You can also choose the kind of idea. When you use a word you have learned, it becomes <b>Active</b>.</p><p>Entries stay on this device. They are in your backup, and in the report only if you tick “Include my diary”.</p>',
          'diary',
        ],
      ],
    ],
    [
      'The app and your progress',
      [
        [
          'install',
          'Install it on your phone',
          '<p>Do this <b>before the first lesson</b>, because the app on the home screen keeps its own progress.</p><p><b>iPhone:</b> open the link in Safari, tap Share, then Add to Home Screen, then Add.</p><p><b>Android:</b> open the link in Chrome, tap the ⋮ menu, then Add to Home screen or Install.</p><p>After that, always use this icon. The internet is needed only the first time: later the app works without it. When a new version is ready, a message with an <b>Update</b> button appears.</p>',
        ],
        [
          'backup',
          'Keep your progress safe',
          '<p>Your progress is only on this phone. If you clear the site data, it is lost.</p><ol><li>Once a week open <b>Progress</b> and tap “Save my progress”.</li><li>Keep the file in the cloud or in Telegram Saved Messages.</li><li>On a new phone tap “Restore my progress” and choose the latest file. You see what is inside before anything changes.</li></ol><p>This file is about you: progress, every answer, diary and settings. Tick “Also include my courses” to add the words of your own courses. Don’t share it, because your diary is inside.</p>',
          'progress',
        ],
        [
          'undo',
          'Bring things back or start again',
          '<p>Deleted something by mistake? Tap <b>Undo</b> at once, or open ⚙️ <b>Settings</b>, then <b>Recently deleted</b>. Courses, words and diary entries stay there for 30 days. The app also keeps a copy before you import words or restore a backup.</p><p>You can learn again from the beginning:</p><ul><li><b>one word</b>: on its page</li><li><b>some words</b>, for example only the learned ones: Settings, Start some words again</li><li><b>everything</b>: Start over at the end of Settings. Your courses stay.</li></ul><p><b>Clear history</b> in Settings deletes only your study days, charts and past answers. Your words stay as they are.</p>',
          'trash',
        ],
        [
          'report',
          'The report',
          '<p>“My report” in <b>Progress</b> makes a PDF that shows your helper how you are doing. It can include the list of all your words and your diary. The app never sends it by itself.</p>',
          'report',
        ],
        [
          'data',
          'What the app remembers',
          '<p>Everything stays on this device:</p><ul><li>your words and when to review each of them</li><li>every answer: the date, the kind of question and if it was right. The last ten are on the page of each word.</li><li>your study days, goals and practice results</li><li>your diary and settings</li><li>your courses and your changes in them</li><li>what you deleted in the last 30 days</li><li>the last technical problems, to help fix them</li></ul>',
        ],
      ],
    ],
  ],
  ru: [
    [
      'Каждый день',
      [
        [
          'day',
          'Как заниматься каждый день',
          '<p>В разделе «Сегодня» нажмите внизу <b>Начать</b>. Приложение само выберет, что сейчас полезнее, а после каждой части предложит следующую. Можно выбрать и самостоятельно:</p><ul><li><b>Ежедневное повторение</b>: слова, которые скоро могут забыться. В первый раз вы слушаете слово и выбираете перевод, потом пишете его или вспоминаете по карточке.</li><li><b>Учить новые слова</b>: сначала вы знакомитесь с двумя-тремя словами, выбираете перевод и собираете слова из букв. После верного ответа следующее слово появится само, а нажатие откроет его сразу. После ошибки слово показывается ещё раз, а задание вернётся чуть позже. После трёх ошибок в одном слове оно откладывается на завтра, поэтому урок не затянется. Урок можно прервать и потом продолжить с того же места. Чтобы начать его заново или взять другие слова, нажмите «Учить новые слова». На карточке нового слова <b>«Уже знаю»</b> отмечает его как знакомое, а <b>«Пропустить»</b> только переносит его в конец списка.</li><li><b>Повторение на скорость</b>: игра с уже начатыми словами. Она идёт, пока не закончатся 3 жизни или ваши слова, а времени на ответ становится всё меньше. Ежедневное повторение она не заменяет.</li><li><b>Трудные слова</b>: дополнительная практика со словами, которые даются труднее.</li></ul><p>Первые два режима – план на день, остальные по желанию. Достаточно 20–25 минут в день. Нет времени? Дайте 10 ответов, и день засчитается.</p>',
          'today',
        ],
        [
          'plan',
          'Что и сколько учить',
          '<p>В настройках ⚙️ откройте «Цели обучения». Там можно выбрать уровни и темы новых слов, их число в день и в одном уроке, а также количество дней занятий в неделю.</p><p>Каждое новое слово возвращается примерно 8 раз, поэтому 6 новых слов в день позже означают около 50 ответов в ежедневном повторении. Если это много, на время уменьшите число новых слов.</p><p>Если вы помните почти всё, приложение предложит учить больше новых слов в день. Если многое забывается или накопилось на повторение, предложит меньше. Без вашего согласия ничего не изменится.</p>',
          'goals',
        ],
        [
          'why',
          'Почему слова возвращаются',
          '<p>Слово запоминается лучше всего, если повторить его незадолго до того, как оно забудется. Поэтому после урока слово вернётся через несколько дней, потом через неделю-две, потом через месяц и позже. С каждым верным ответом перерыв становится длиннее.</p><p>Если вы забыли слово, оно появится ещё раз в этом же уроке и завтра. Это нормально: слова, над которыми пришлось потрудиться, запоминаются надолго.</p><p>«Долгая память» в разделе «Прогресс» показывает, сколько слов вы помните после трёх недель без повторения. Это важнее, чем число начатых слов.</p>',
        ],
        [
          'miss',
          'Если вы пропустили несколько дней',
          '<p>Ничего не потеряется. Слова просто ждут вас в ежедневном повторении.</p><p>Если их накопилось много, приложение предложит сначала повторить их, а новые слова отложить. Не пытайтесь сделать всё за один вечер: устали – остановитесь и продолжите завтра.</p>',
        ],
        [
          'check',
          'Быстрая проверка',
          '<p>Выбирайте «Знаю», только если сразу вспомнили перевод и можете составить с этим словом предложение. Если сомневаетесь, выбирайте «Не знаю».</p><p>Слово, которое вы отметили как знакомое, один раз появится в повторении, чтобы убедиться, что вы его помните. Если помните, больше оно не вернётся. Если нет, вы будете учить его как остальные. В «Целях обучения» можно выбрать, чтобы такие слова повторялись и дальше или не появлялись совсем. Отметили слово по ошибке? Нажмите «Учить это слово» на его странице.</p><p>Проверить другие слова можно в любое время: кнопка «Что я уже знаю?» есть в «Целях обучения» и на странице каждой темы. Проверку можно прервать, ответы сохранятся.</p>',
        ],
      ],
    ],
    [
      'Слова',
      [
        [
          'buttons',
          'Кнопки на карточках',
          '<ul><li><b>Помню / Не помню</b>: отвечайте честно, от этого зависит, когда слово появится снова.</li><li><b>Слишком легко</b>: слово появится гораздо позже.</li><li><b>Подсказка</b>: открывает ещё одну букву, но слово вернётся раньше.</li><li><b>Динамик</b> рядом со словом или предложением: послушать. Нажмите ещё раз, чтобы услышать медленно: значок станет черепахой.</li><li><b>Назад</b>: нажали не туда? Кнопка вернёт предыдущий вопрос, как будто вы ещё не отвечали. В уроках и повторении можно вернуться до десяти раз.</li><li><b>Мой ответ правильный</b>: засчитывает то, что вы написали. Можно отметить, чтобы этот ответ принимался всегда.</li></ul><p>Забытое слово появится ещё раз в этом же уроке и завтра.</p><p>На компьютере можно отвечать с клавиатуры: маленькая цифра на ответе – это его клавиша, пробел переворачивает карточку, Enter – дальше.</p>',
        ],
        [
          'mine',
          'Мои слова',
          '<p>В разделе «Прогресс», в блоке «Мои слова», нажмите <b>Показать все мои слова</b>: там собрано всё, что вы начали учить. Растение показывает, сколько слово продержится в памяти:</p><ul><li><b>Семечко</b>: урок ещё не закончен.</li><li><b>Росток</b>: несколько дней.</li><li><b>Стебель</b>: около недели или дольше.</li><li><b>Бутон</b>: около двух недель или дольше.</li><li><b>Цветок</b>: три недели или дольше. Слово выучено.</li></ul><p>Растение растёт от верных ответов в ежедневном повторении. Если вы забыли слово, оно станет меньше, но не больше чем на две стадии. Слова, которые вы знали раньше, отмечены галочкой.</p>',
          'mine',
        ],
        [
          'statuses',
          'Что значат статусы слов',
          '<ul><li><b>Новое</b>: вы ещё не начали его учить.</li><li><b>Учу</b>: слово часто повторяется.</li><li><b>Выучено</b>: вы помните его 3 недели и дольше или знали с самого начала.</li><li><b>Активное</b>: вы использовали его в дневнике.</li></ul><p>У некоторых слов две карточки, потому что у них разные значения, например <b>right</b>: «правильный» и «право». Второе значение появляется не раньше чем через неделю после первого.</p><p>Слово становится <b>трудным</b>, если вы сделали с ним две ошибки или больше в уроке или забыли его в два разных дня. Потренируйте его в режиме «Трудные слова» на странице «Сегодня» или напишите с ним что-нибудь о себе в дневнике. После первого правильного повторения оно больше не считается трудным. Если вы забыли его дважды, нужны три правильных повторения подряд.</p>',
        ],
        [
          'topics',
          'Темы и списки слов',
          '<p>В разделе «Слова» можно открыть любую тему, прочитать её слова, посмотреть карточки или добавить её в свои темы. У каждого слова есть уровень от A1 до B2. Нажмите «Уровни», чтобы увидеть слова по уровням.</p><p>На странице «Все слова» есть поиск и фильтры. Кнопка «Скрыть перевод» поможет проверить себя по списку. Нажмите «PDF», чтобы напечатать найденные слова или отправить их кому-нибудь.</p>',
          'words',
        ],
        [
          'verbs',
          'Формы глаголов',
          '<p>Глаголы вроде go – went – gone не подчиняются правилам, поэтому их формы нужно запомнить. Они есть на карточках этих глаголов и в разделе «Слова», «Формы глаголов».</p><p>В тренировке вы сначала выбираете правильную форму, а после двух верных ответов пишете её. Чем лучше вы знаете глагол, тем реже он появляется. Эта тренировка не входит в ежедневное повторение, занимайтесь ей, когда есть время. После десяти ответов день засчитается.</p><p>Для остальных глаголов есть «Правила -ed»: там показано, как писать прошедшее время: stop – stopped, study – studied.</p>',
          'verbs',
        ],
        [
          'courses',
          'Курсы и свои слова',
          '<p>Все слова собраны в курсах. Начинаете вы с начального курса. Готовы ещё три, их можно включить в «Целях обучения». <b>«Английский для жизни»</b>: фразы для реальных ситуаций, например для знакомства, кафе или поездки. <b>«Работа и учёба»</b> для тех, кто знает большинство слов A2: выберите только нужное, например собеседования, письма, IT или университет. <b>IELTS Academic</b> пригодится, когда вы знаете большинство слов B1 или готовитесь к экзамену. Свои курсы тоже можно добавить: откройте настройки ⚙️, затем «Управление курсами», и нажмите «Импортировать слова».</p><ul><li>Выберите файл Excel или CSV, вставьте список или откройте курс, которым с вами поделились. Нужны только слово и перевод.</li><li>Есть только слова? На странице импорта можно получить готовый запрос для ChatGPT, Claude или другого ИИ. Вставьте его ответ и проверьте слова перед сохранением.</li><li>В настройках ⚙️ откройте «Цели обучения» и отметьте курсы, которые хотите учить. Новые слова берутся из них по очереди.</li><li>Если слово с одинаковым переводом есть в двух курсах, учить его нужно один раз. На странице слова можно выбрать «Учить отдельно».</li><li>В «Управлении курсами» курс можно переименовать, экспортировать или удалить. В экспортированном файле только слова, поэтому им можно делиться.</li></ul><p>Любой курс можно менять:</p><ul><li>Кнопка + в разделе «Слова» добавляет одно слово. Она есть и на странице курса.</li><li><b>Изменить</b> и <b>Удалить</b> есть на странице каждого слова. У изменённого слова можно посмотреть и вернуть оригинал.</li><li><b>Выбрать</b> в списке позволяет перенести или удалить сразу много слов.</li><li><b>Изменить тему</b> можно на её странице.</li></ul><p>Исходный курс всегда сохраняется, к нему можно вернуться. Ваши изменения хранятся только на этом устройстве, поэтому после больших правок экспортируйте курс.</p>',
          'courses',
        ],
      ],
    ],
    [
      'Звуки и дневник',
      [
        [
          'sounds',
          'Звуки и произношение',
          '<p>В разделе «Звуки» есть алфавит, таблица всех звуков и страницы с основными правилами. Читать их по порядку не нужно: заглядывайте, когда слово звучит неожиданно. Несколько раз в неделю отвечайте на 10 вопросов в тренировке. Раз в месяц записывайте рассказ на одну и ту же тему и сравнивайте записи.</p><p>Если в вопросе тренировки ошибка, после ответа нажмите «Здесь ошибка». Можно выбрать правильный ответ или скрыть вопрос.</p><p>Нет звука? Отключите беззвучный режим на iPhone и откройте «Проверка звука» в настройках ⚙️.</p>',
          'sounds',
        ],
        [
          'diary',
          'Дневник',
          '<p>Дневник только для вас. Пишите о своём дне, о фильме или о планах, сколько и когда хочется. Записи никто не проверяет.</p><p>Не знаете, о чём писать? Нажмите «Дайте мне идею» и получите маленькое задание: использовать несколько ваших слов, что-то описать, составить список, ответить на сообщение или представить ситуацию. Задание сохранится вместе с записью. Вид идеи можно выбрать. Если вы используете выученное слово, оно станет <b>активным</b>.</p><p>Записи хранятся на этом устройстве. Они попадают в резервную копию, а в отчёт только если вы отметите «Добавить дневник».</p>',
          'diary',
        ],
      ],
    ],
    [
      'Приложение и прогресс',
      [
        [
          'install',
          'Как установить на телефон',
          '<p>Сделайте это <b>до первого урока</b>: у приложения на экране телефона свой отдельный прогресс.</p><p><b>iPhone:</b> откройте ссылку в Safari, нажмите «Поделиться», затем «На экран „Домой“» и «Добавить».</p><p><b>Android:</b> откройте ссылку в Chrome, нажмите меню ⋮, затем «Добавить на главный экран» или «Установить».</p><p>После этого всегда открывайте приложение через этот значок. Интернет нужен только в первый раз, потом всё работает и без него. Когда готова новая версия, появляется сообщение с кнопкой «Обновить».</p>',
        ],
        [
          'backup',
          'Как не потерять прогресс',
          '<p>Прогресс хранится только на этом телефоне. Если очистить данные сайта, он пропадёт.</p><ol><li>Раз в неделю открывайте «Прогресс» и нажимайте «Сохранить мой прогресс».</li><li>Храните файл в облаке или в «Избранном» в Telegram.</li><li>На новом телефоне нажмите «Восстановить мой прогресс» и выберите последний файл. Сначала вы увидите, что внутри.</li></ol><p>В этом файле всё о вас: прогресс, все ответы, дневник и настройки. Чтобы добавить слова своих курсов, отметьте «Добавить мои курсы». Не делитесь этим файлом: внутри ваш дневник.</p>',
          'progress',
        ],
        [
          'undo',
          'Вернуть удалённое или начать заново',
          '<p>Удалили что-то случайно? Сразу нажмите «Отменить» или откройте настройки ⚙️, раздел «Недавно удалённое». Курсы, слова и записи дневника хранятся там 30 дней. Ещё приложение сохраняет копию перед импортом слов и перед восстановлением прогресса.</p><p>Начать заново можно:</p><ul><li><b>одно слово</b>: на его странице</li><li><b>часть слов</b>, например только выученные: Настройки, «Начать часть слов заново»</li><li><b>всё</b>: «Начать всё сначала» внизу настроек. Курсы останутся.</li></ul><p><b>«Очистить историю»</b> в настройках удаляет только дни занятий, графики и прошлые ответы. Слова не изменятся.</p>',
          'trash',
        ],
        [
          'report',
          'Отчёт',
          '<p>Кнопка «Мой отчёт» в разделе «Прогресс» делает PDF, чтобы показать ваши успехи тому, кто помогает вам учиться. В него можно добавить список всех ваших слов и дневник. Само приложение ничего не отправляет.</p>',
          'report',
        ],
        [
          'data',
          'Что запоминает приложение',
          '<p>Всё хранится только на этом устройстве:</p><ul><li>ваши слова и дни, когда их повторять</li><li>каждый ответ: дата, вид задания, верно или нет. Последние десять видны на странице слова.</li><li>дни занятий, цели и результаты практики</li><li>дневник и настройки</li><li>курсы и ваши изменения в них</li><li>всё удалённое за последние 30 дней</li><li>последние технические ошибки, чтобы их было легче исправить</li></ul>',
        ],
      ],
    ],
  ],
};
