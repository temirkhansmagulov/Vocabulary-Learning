// Ideas for the diary: short tasks in simple English with a translation.
// To add an idea, write one more line: 'English | Russian'. js/app.js chooses them at random.

const PROMPT_ICONS = {
  words: 'words',
  day: 'clock',
  describe: 'palette',
  list: 'shopping-basket',
  reply: 'message',
  scene: 'users',
  story: 'clapperboard',
  opinion: 'lightbulb',
};
const PROMPT_TEXT = {
  // the learner's own words are shown under these
  words: `
Write a short story with these words. | Напишите короткую историю с этими словами.
Write one sentence with each word. | Напишите по одному предложению с каждым словом.
Write something true about yourself with these words. | Напишите что-нибудь правдивое о себе с этими словами.
Write a funny sentence with all these words. | Напишите смешное предложение со всеми этими словами.
Write three questions with these words. | Напишите три вопроса с этими словами.
Use these words to write about last week. | Напишите о прошлой неделе, используя эти слова.
Write a message to a friend with these words. | Напишите сообщение другу с этими словами.`,
  day: `
What did you do this morning? | Что вы делали сегодня утром?
Write three good things about today. | Напишите три хорошие вещи о сегодняшнем дне.
What are you going to do tomorrow? | Что вы собираетесь делать завтра?
What was the hardest part of your day? | Что сегодня было самым трудным?
What did you eat today? Was it good? | Что вы сегодня ели? Было вкусно?
Who did you talk to today? What about? | С кем вы сегодня говорили? О чём?
What made you laugh this week? | Что рассмешило вас на этой неделе?
How do you feel right now, and why? | Как вы себя сейчас чувствуете и почему?
What did you learn today? | Что нового вы сегодня узнали?
What did you want to do today but didn't? | Что вы хотели сделать сегодня, но не сделали?
Write about your last weekend. | Напишите о своих прошлых выходных.
What is your plan for the next weekend? | Какие у вас планы на следующие выходные?
What do you usually do in the evening? | Что вы обычно делаете вечером?
What is the best thing that happened this month? | Что самое хорошее случилось в этом месяце?`,
  describe: `
Look around. Describe the room you are in. | Посмотрите вокруг. Опишите комнату, в которой вы находитесь.
What can you see from your window? | Что видно из вашего окна?
Describe your best friend. | Опишите своего лучшего друга.
Describe the weather today. | Опишите сегодняшнюю погоду.
Describe the last photo on your phone. | Опишите последнюю фотографию в вашем телефоне.
Describe your favorite place in your city. | Опишите любимое место в своём городе.
Describe a thing near you. Don't say its name. | Опишите предмет рядом с вами, не называя его.
Describe the clothes you are wearing now. | Опишите, что на вас сейчас надето.
Describe your way to work or school. | Опишите свой путь на работу или учёбу.
Describe a meal you love. How do people cook it? | Опишите любимое блюдо. Как его готовят?
Describe an animal you know well. | Опишите животное, которое вы хорошо знаете.
Describe a person in your family. | Опишите человека из своей семьи.
Describe the home of your dreams. | Опишите дом своей мечты.`,
  list: `
Write a shopping list for the week. | Напишите список покупок на неделю.
Write a to-do list for tomorrow. | Напишите список дел на завтра.
What would you put in a suitcase for a trip to the sea? | Что бы вы положили в чемодан для поездки на море?
Write five things you want to buy one day. | Напишите пять вещей, которые хотите когда-нибудь купить.
Make a list for a birthday party: food, guests, games. | Составьте список для дня рождения: еда, гости, игры.
Write ten things you can find in a kitchen. | Напишите десять вещей, которые есть на кухне.
Write what you need to cook your favorite dish. | Напишите, что нужно для вашего любимого блюда.
Write five rules for your home. | Напишите пять правил для своего дома.
Write seven things that make you happy. | Напишите семь вещей, которые делают вас счастливым.
Write five places you want to visit, and why. | Напишите пять мест, где хотите побывать, и почему.
Write presents for three people you know. | Напишите, что подарить трём знакомым людям.
Write five habits you want to have. | Напишите пять привычек, которые хотите завести.`,
  reply: `
A friend writes: “I can't come tonight, sorry!” Answer. | Друг пишет: «Извини, сегодня вечером не смогу прийти!» Ответьте.
A friend writes: “I got the job!” Answer. | Друг пишет: «Меня взяли на работу!» Ответьте.
A friend writes: “I'm so bored. What can I do?” Answer. | Друг пишет: «Мне так скучно. Чем заняться?» Ответьте.
A friend writes: “Can you lend me some money?” Answer. | Друг пишет: «Можешь одолжить мне денег?» Ответьте.
A friend writes: “What should I cook for dinner?” Answer. | Друг пишет: «Что приготовить на ужин?» Ответьте.
A friend writes: “I failed my exam.” Answer. | Друг пишет: «Я не сдал экзамен». Ответьте.
A friend writes: “I'm coming to your city! What can we do?” Answer. | Друг пишет: «Я еду в твой город! Чем займёмся?» Ответьте.
Your boss writes: “Can you work on Saturday?” Answer. | Начальник пишет: «Вы можете поработать в субботу?» Ответьте.
Your neighbor writes: “Your music is too loud.” Answer. | Сосед пишет: «У вас слишком громкая музыка». Ответьте.
You are late for a meeting. Write a message. | Вы опаздываете на встречу. Напишите сообщение.
Invite a friend to your birthday. | Пригласите друга на свой день рождения.
Thank someone for a present. | Поблагодарите кого-нибудь за подарок.
A friend writes: “I can't sleep at night.” Give some advice. | Друг пишет: «Не могу спать по ночам». Дайте совет.`,
  scene: `
You are in a café, but the soup is cold. What do you say? | Вы в кафе, но суп холодный. Что вы скажете?
You are at a hotel. The shower doesn't work. Talk to the receptionist. | Вы в гостинице. Душ не работает. Поговорите с администратором.
You are lost in a new city. Ask someone for help. | Вы заблудились в незнакомом городе. Попросите о помощи.
You are at the doctor's. Say what hurts. | Вы у врача. Расскажите, что болит.
You want to return shoes to a shop. What do you say? | Вы хотите вернуть обувь в магазин. Что вы скажете?
You are at a job interview. Tell them about yourself. | Вы на собеседовании. Расскажите о себе.
You are on a plane. Start a talk with the person next to you. | Вы в самолёте. Начните разговор с соседом.
You left your bag in a taxi. Call the company. | Вы забыли сумку в такси. Позвоните в компанию.
You want to rent an apartment. Ask the owner five questions. | Вы хотите снять квартиру. Задайте хозяину пять вопросов.
You are a waiter. Write what you say to your guests. | Вы официант. Напишите, что вы говорите гостям.
You are a guide in your city. Tell tourists about one place. | Вы гид в своём городе. Расскажите туристам об одном месте.
Your friend broke your phone. Write your talk. | Друг сломал ваш телефон. Напишите ваш разговор.`,
  story: `
You found a bag of money in the street. What happens next? | Вы нашли на улице сумку с деньгами. Что было дальше?
You wake up and you are ten years old again. | Вы просыпаетесь, и вам снова десять лет.
You can speak with animals for one day. | Один день вы можете говорить с животными.
There is no internet for a week. What do you do? | Целую неделю нет интернета. Что вы будете делать?
Your cat writes about its day. | Ваш кот пишет о своём дне.
Someone knocks at your door at midnight. Who is it? | В полночь кто-то стучит в дверь. Кто это?
You live in the year 2100. Describe your morning. | Вы живёте в 2100 году. Опишите своё утро.
You can go back to one day in your life. Which day? | Вы можете вернуться в один день своей жизни. Какой это день?
You are the president for a day. What do you change? | Вы президент на один день. Что вы измените?
Tell a dream you remember. | Расскажите сон, который вы помните.
You are alone on an island. What do you do first? | Вы одни на острове. Что вы сделаете сначала?
Finish the story: “I opened the old box and saw…” | Закончите историю: «Я открыл старую коробку и увидел…»`,
  opinion: `
Is it better to live in a city or in a village? Why? | Где лучше жить: в городе или в деревне? Почему?
Tea or coffee? Explain your choice. | Чай или кофе? Объясните свой выбор.
Tell a friend about a movie you like. | Расскажите другу о фильме, который вам нравится.
Do children need phones? | Нужны ли детям телефоны?
What is the best age? Why? | Какой возраст самый лучший? Почему?
Is it good to work from home? | Хорошо ли работать из дома?
What makes a good friend? | Каким должен быть хороший друг?
Which season do you like most? | Какое время года вам нравится больше всего?
What was a good decision in your life? | Какое решение в вашей жизни было удачным?
Is money important for a happy life? | Важны ли деньги для счастливой жизни?
What do you want to change in your city? | Что бы вы хотели изменить в своём городе?
What advice do you have for someone who learns English? | Что бы вы посоветовали тому, кто учит английский?`,
};
const PROMPTS = Object.entries(PROMPT_TEXT).flatMap(([k, lines]) =>
  lines
    .trim()
    .split('\n')
    .map((line, i) => {
      const [en, ru] = line.split(' | ');
      return { id: k + i, k, en: en.trim(), ru: ru?.trim() };
    }),
);

// A random idea. Every kind has the same chance, however many ideas it has. seen: ids of the last ideas, the newest last.
function choosePrompt(kinds, seen = [], rand = Math.random) {
  const pick = (a) => a[Math.floor(rand() * a.length)],
    last = seen.at(-1)?.replace(/\d+$/, ''),
    k = pick(kinds.length > 1 ? kinds.filter((x) => x !== last) : kinds),
    all = PROMPTS.filter((p) => p.k === k),
    fresh = all.filter((p) => !seen.slice(-Math.ceil(PROMPTS.length / 2)).includes(p.id));
  return pick(fresh.length ? fresh : all.filter((p) => p.id !== seen.at(-1)));
}
