/**
 * Сюжетный модуль: Пролог (3 шага с ветками по классам),
 * сквозной спутник Вещий Ворон, уникальные реплики перед боссами
 * и сцены-развязки после победы над каждым из 10 владык.
 * Полная двуязычная поддержка (RU / EN).
 */

export const RAVEN = {
  icon: '🐦‍⬛',
  name: 'Вещий Ворон',
  nameEn: 'Prophetic Raven'
};

export const PROLOGUE = {
  // Шаг 1: Катастрофа
  step1: {
    icon: '🌑',
    kicker: 'Пролог · I / III',
    kickerEn: 'Prologue · I / III',
    title: 'Ночь Расколотой Печати',
    titleEn: 'Night of the Shattered Seal',
    text: 'Три луны назад над Пепельным Курганом треснуло небо. Древняя Печать, веками державшая мёртвых под землёй, рассыпалась в прах. Серый пепел накрыл княжеские земли, погасил очаги и разбудил забытых воевод Нави. Из сердца Кургана поднялся Владыка Пепла — и с каждым рассветом его тень ползёт всё дальше.',
    textEn: 'Three moons ago, the sky cracked above the Ash Kurgan. The ancient Seal that bound the dead beneath the earth shattered to dust. Gray cinders blanketed the realm, snuffed out hearths, and roused forgotten warlords of Nav. From the Kurgan’s heart rose the Ash Lord—and with each dawn, his shadow creeps farther.'
  },

  // Шаг 2: Личный мотив класса
  step2ByClass: {
    vityaz: {
      icon: '🛡️',
      title: 'Клятва Последнего Витязя',
      titleEn: 'Oath of the Last Vityaz',
      speaker: 'Витязь Пепла',
      speakerEn: 'Ash Vityaz',
      quote: '«Моя дружина осталась у сгоревших ворот. Пока я держу щит — их имена не станут пеплом.»',
      quoteEn: '“My warband fell at the burned gates. While I hold this shield, their names shall not turn to ash.”',
      text: 'Ты — последний уцелевший из княжеской дружины, посланной остановить первый прорыв. Твой щит оплавлен жарким ветром Кургана, но сталь крепка. Ты возвращаешься туда, откуда не вернулся никто, — чтобы закончить начатое побратимами.',
      textEn: 'You are the last survivor of the prince’s warband sent to halt the first breach. Your shield is scorched by the Kurgan’s hot wind, yet the steel holds. You return where none came back—to finish what your brothers began.'
    },
    vedunya: {
      icon: '🔮',
      title: 'Зов Умирающих Корней',
      titleEn: 'Call of the Dying Roots',
      speaker: 'Ведунья Нави',
      speakerEn: 'Nav Sorceress',
      quote: '«Земля хрипит под серым снегом. Если не запечатать разлом — Явь и Навь сольются навеки.»',
      quoteEn: '“The earth gasps beneath gray snow. Unless the rift is sealed, Yav and Nav will merge forever.”',
      text: 'Тебе ведомы шепоты болот и язык древних рун. Когда Печать лопнула, духи леса закричали в один голос. Ты взяла посох из мореного дуба и шагнула в пепел — не ради славы, а чтобы вернуть равновесие между мирами живых и мёртвых.',
      textEn: 'You know the whispers of the mire and the tongue of ancient runes. When the Seal broke, the forest spirits cried out as one. You took your bog-oak staff and stepped into the ash—not for glory, but to restore the balance between living and dead.'
    },
    sledopyt: {
      icon: '🏹',
      title: 'След Заставы Грозы',
      titleEn: 'Trail of the Storm Outpost',
      speaker: 'Следопыт Грозы',
      speakerEn: 'Storm Ranger',
      quote: '«Застава исчезла без боя — лишь следы волков и пепел на снегу. Я найду того, кто их увёл.»',
      quoteEn: '“The outpost vanished without a fight—only wolf tracks and ash on snow. I will hunt down whatever took them.”',
      text: 'Пограничная застава, где ты вырос, опустела за одну ночь. Ни тел, ни крови — только обугленные стрелы, указывающие в сторону Пепельного Бора. Ты натянул тетиву и пошёл по следу туда, куда даже звери боятся ступить.',
      textEn: 'The border outpost where you grew up emptied in a single night. No bodies, no blood—only charred arrows pointing toward the Ashen Pinewood. You strung your bow and followed the trail where even wild beasts dare not tread.'
    }
  },

  // Шаг 3: Встреча с Вещим Вороном и первый выбор
  step3: {
    icon: '🐦‍⬛',
    kicker: 'Пролог · III / III',
    kickerEn: 'Prologue · III / III',
    title: 'Встреча у Обугленной Сосны',
    titleEn: 'Meeting at the Charred Pine',
    ravenLine: '«Кар-р... Живой, да ещё и упрямый! Давно к Кургану не ходили те, в ком ещё теплится искра. Зови меня Вещим Вороном. Я знаю тропы сквозь пепел — и помню, кто сломал Печать. Скажи, с какой клятвой ты ступаешь в бор?»',
    ravenLineEn: '“Caw... Alive, and stubborn too! Long has it been since one with a warm spark walked toward the Kurgan. Call me the Prophetic Raven. I know the paths through ash—and I remember who broke the Seal. Tell me: with what oath do you enter the wood?”',
    desc: 'Выбери свою первую клятву — она определит стартовый дар и откликнется в пути:',
    descEn: 'Choose your first oath—it grants a starting boon and shapes your path:',
    choices: [
      {
        id: 'light',
        tag: '☀️ Свет', tagEn: '☀️ Light', cls: 'tag-light',
        text: '«Я спасу тех, кто ещё жив, и запечатаю Курган.» (+10 макс. HP, +15 щита в 1-м бою, +8 Свет)',
        textEn: '“I will save the living and seal the Kurgan.” (+10 Max HP, +15 Shield in 1st battle, +8 Light)',
        align: 8, maxHp: 10, campShield: 15
      },
      {
        id: 'balance',
        tag: '⚖️ Путь', tagEn: '⚖️ Balance', cls: 'tag-neutral',
        text: '«Мне нужна правда о Печати — и припасы на долгую дорогу.» (+45 золота)',
        textEn: '“I want the truth of the Seal—and supplies for the road.” (+45 Gold)',
        align: 0, gold: 45
      },
      {
        id: 'ash',
        tag: '🔥 Пепел', tagEn: '🔥 Ash', cls: 'tag-dark',
        text: '«Если Курган хочет войны — я выжгу его силой его же рун.» (+2 к Атаке, -8 Пепел)',
        textEn: '“If the Kurgan wants war, I will burn it with its own runes.” (+2 Base Attack, -8 Ash)',
        align: -8, atk: 2
      }
    ]
  }
};

/** Комментарии Вещего Ворона в начале каждой из 10 глав */
export const RAVEN_CHAPTER_NOTES = {
  1: {
    ru: '«Держись корней, путник. В Пепельном Бору правит Костяной Воевода — первый цепной пёс Кургана. Сломи его, и тропа в топи откроется.»',
    en: '“Keep to the roots, traveler. The Bone Voivode rules the Ashen Pinewood—the Kurgan’s first hound. Break him, and the marsh trail opens.”'
  },
  2: {
    ru: '«Запах гнили и ведьминых трав... Матерь Топей слышит каждый шаг по воде. Опасайся её яда и не верь блуждающим огням.»',
    en: '“The stench of rot and witch-herbs... The Mother of the Mire hears every step in the water. Beware her venom and trust no marsh lights.”'
  },
  3: {
    ru: '«Слышишь вой? В Волчьем Овраге кровь течёт быстрее воды. Альфа-Волкодлак рвёт щиты одним взмахом — береги раны от кровотечения.»',
    en: '“Hear that howl? In Wolf Ravine, blood flows faster than water. The Alpha Skinchanger shreds shields in one swipe—guard against bleeding.”'
  },
  4: {
    ru: '«Холод здесь не простой — он вытягивает ману из рун. Ледяной Богатырь когда-то охранял княжий перевал от беды, а теперь стал ею сам.»',
    en: '“This frost is unnatural—it drains mana from your runes. The Glacial Bogatyr once guarded the prince’s pass from doom, yet now has become it.”'
  },
  5: {
    ru: '«Храм Затмения... Вот где началась беда. Волхв Затмения знает правду о том, чьи руки сорвали Печать. Вырви её у него из горла.»',
    en: '“The Temple of Eclipse... Here is where the calamity began. The Eclipse Volkhv knows whose hands tore the Seal. Wrest the truth from him.”'
  },
  6: {
    ru: '«Камень плавится под ногами. После слов Волхва сомнений нет: Печать сломали изнутри. В Огненных Разломах Жрец Пепла куёт новое войско.»',
    en: '“Stone melts underfoot. After the Volkhv’s words, doubt is gone: the Seal was broken from within. In the Fiery Rifts, the Ash Priest forges a new host.”'
  },
  7: {
    ru: '«Забытое Городище... Когда-то здесь стояла столица Первого Князя. Я помню звон этих башен... Прости, путник, старая память жжёт крылья.»',
    en: '“The Forgotten Stronghold... Once the First Prince’s capital stood here. I remember the chime of these towers... Forgive me, traveler, old memory burns my wings.”'
  },
  8: {
    ru: '«Мёртвые Озёра отражают не лицо, а душу. Я больше не могу скрывать: я — осколок волхва, который ставил Печать. За Палачом Кургана — сами Врата.»',
    en: '“The Dead Lakes mirror not the face, but the soul. I can hide it no longer: I am a shard of the volkhv who forged the Seal. Beyond the Kurgan Executioner lie the Gates.”'
  },
  9: {
    ru: '«Врата Печати. За ними спит не чудовище, а Первый Князь, променявший свой народ на вечный пепел. Срази Стража — и мы войдём в Сердце.»',
    en: '“The Gates of the Seal. Beyond them sleeps no mere beast, but the First Prince who traded his people for eternal ash. Defeat the Warden, and we enter the Heart.”'
  },
  10: {
    ru: '«Вот и конец пути, друг мой. Сердце Кургана бьётся прямо перед нами. Какой бы выбор ты ни сделал — пусть руны не дрогнут в твоих руках!»',
    en: '“Here is the journey’s end, my friend. The Heart of the Kurgan beats right before us. Whatever choice you make—may the runes stay steady in your hands!”'
  }
};

/** Дополнительная реакция Ворона на сильный сдвиг кармы (Свет / Пепел) */
export function getRavenKarmaNote(align, isEn) {
  if (align >= 18) {
    return isEn
      ? '“The light in you grows fierce—even the ash retreats from your footsteps.”'
      : '«Свет в тебе крепнет — даже серый пепел отступает от твоих шагов.»';
  }
  if (align <= -18) {
    return isEn
      ? '“Careful, traveler... The Kurgan’s fire already glints in your eyes. Do not become what you hunt.”'
      : '«Осторожнее, путник... Огонь Кургана уже блестит в твоих глазах. Не стань тем, на кого охотишься.»';
  }
  return null;
}

/** Уникальные предбоевые ответы героя и пост-боссовые развязки по 10 главам */
export const BOSS_NARRATIVE = {
  1: {
    heroReply: '«Твоя черта из пепла не удержит живых. Пропусти — или рассыпься в прах!»',
    heroReplyEn: '“Your line of ash cannot hold the living. Step aside—or crumble to dust!”',
    bossLastWords: '«Клятва... князя... держит нас даже в могиле... Иди в топи, смертный... там узнаешь цену бессмертия...»',
    bossLastWordsEn: '“The prince’s... oath... binds us even in the grave... Go to the marshes, mortal... learn the price of eternity...”',
    ravenAftermath: '«Воевода пал, а его кости осыпались тихим пеплом. Ты слышал? Он упомянул клятву князя. Вперёд — к Костяным Топям.»',
    ravenAftermathEn: '“The Voivode has fallen, his bones turning to quiet ash. Did you hear? He spoke of a prince’s oath. Onward—to the Bone Marshes.”'
  },
  2: {
    heroReply: '«Трясина не заберёт меня. Твой яд бессилен против живой воли!»',
    heroReplyEn: '“The mire will not claim me. Your venom is powerless against a living will!”',
    bossLastWords: '«Воды... снова чисты... Мы не звали Курган, путник... Его разбудили в Храме Затмения...»',
    bossLastWordsEn: '“The waters... clear once more... We did not summon the Kurgan, traveler... It was awakened in the Temple of Eclipse...”',
    ravenAftermath: '«Болото выдохнуло, и туман расступился. Храм Затмения — наша цель, но сперва придётся пройти Волчий Овраг.»',
    ravenAftermathEn: '“The bog exhales and the mist parts. The Temple of Eclipse is our goal, yet first we must cross Wolf Ravine.”'
  },
  3: {
    heroReply: '«Я видел зверей пострашнее тебя. Посмотрим, чья сталь острее твоих клыков!»',
    heroReplyEn: '“I have faced fiercer beasts than you. Let us see whether steel bites deeper than fangs!”',
    bossLastWords: '«Р-р-р... Кровавая луна гаснет... На перевале ждёт тот, кто помнит живого Князя...»',
    bossLastWordsEn: '“Grrr... The blood moon fades... Upon the pass waits one who remembers the living Prince...”',
    ravenAftermath: '«Вой стих. Стая разбежалась по скалам. Впереди Ледяной Перевал — приготовься к стуже.»',
    ravenAftermathEn: '“The howling dies. The pack scatters across the crags. Ahead lies the Glacial Pass—brace for the chill.”'
  },
  4: {
    heroReply: '«Спи спокойно, древний воин. Я пришёл освободить тебя от ледяного плена!»',
    heroReplyEn: '“Rest in peace, ancient warrior. I have come to free you from this frozen prison!”',
    bossLastWords: '«Благодарю... за честный бой... Мы клялись стеречь Печать... но волхвы предали нас в Храме...»',
    bossLastWordsEn: '“Thank you... for an honest duel... We swore to guard the Seal... yet the volkhvs betrayed us in the Temple...”',
    ravenAftermath: '«Богатырь опустил клинок с миром. Его слова — ключ. За перевалом уже видны чёрные шпили Храма Затмения.»',
    ravenAftermathEn: '“The Bogatyr lowers his blade in peace. His words are the key. Beyond the pass, the black spires of the Eclipse Temple rise.”'
  },
  5: {
    heroReply: '«Ваши тёмные обряды сломали Печать. Сегодня Затмению придёт конец!»',
    heroReplyEn: '“Your dark rites shattered the Seal. Today the Eclipse ends!”',
    bossLastWords: '«Глупец!.. Не мы звали тьму — сам Первый Князь велел вскрыть Курган, чтобы не знать смерти! Его пламя горит в Разломах...»',
    bossLastWordsEn: '“Fool!.. We did not summon the dark—the First Prince himself ordered the Kurgan opened to cheat death! His fire burns in the Rifts...”',
    ravenAftermath: '«Вот и страшная правда: Печать сорвал сам Первый Князь ради вечной жизни... и сжёг собственное царство. Спускаемся в Огненные Разломы.»',
    ravenAftermathEn: '“There is the grim truth: the First Prince himself broke the Seal for eternal life... and burned his own realm. We descend into the Fiery Rifts.”'
  },
  6: {
    heroReply: '«Твоя кузница пепла погаснет здесь и сейчас!»',
    heroReplyEn: '“Your forge of cinders goes cold here and now!”',
    bossLastWords: '«Огонь... не умирает... В Забытом Городище тебя ждёт тень его столицы... и тень твоей птицы...»',
    bossLastWordsEn: '“Fire... never dies... In the Forgotten Stronghold waits the shadow of his capital... and the shadow of your bird...”',
    ravenAftermath: '«...Не слушай его бредней, путник. Хотя... нет. В Городище я сам расскажу тебе всё. Пойдём.»',
    ravenAftermathEn: '“...Pay his ravings no mind, traveler. No—wait. In the Stronghold, I will tell you everything myself. Come.”'
  },
  7: {
    heroReply: '«Мёртвая столица должна упокоиться. Я пройду сквозь твою бурю!»',
    heroReplyEn: '“The dead capital must rest. I will walk straight through your storm!”',
    bossLastWords: '«Смотри, волхв в перьях... ты снова привёл смертного к нашим стенам... Но печать требует крови...»',
    bossLastWordsEn: '“Look, feathered volkhv... you brought another mortal to our walls... Yet the Seal demands blood...”',
    ravenAftermath: '«Теперь ты знаешь. Я был тем волхвом, что запечатал Курган сто лет назад. Моя душа раскололась на перья, но я ждал такого, как ты. Впереди Мёртвые Озёра.»',
    ravenAftermathEn: '“Now you know. I was the volkhv who sealed the Kurgan a century ago. My soul shattered into feathers, yet I waited for one like you. Ahead lie the Dead Lakes.”'
  },
  8: {
    heroReply: '«Твой топор рубил лишь тех, кто сдавался. Я дойду до Врат!»',
    heroReplyEn: '“Your axe only felled those who surrendered. I will reach the Gates!”',
    bossLastWords: '«Клинок... сломан... Врата Печати открыты... Решай сам, смертный: погасить Курган или взять его венец...»',
    bossLastWordsEn: '“My blade... is broken... The Gates of the Seal stand open... Decide for yourself, mortal: quench the Kurgan or claim its crown...”',
    ravenAftermath: '«Вода озёр затихла. За туманом уже сияет разлом — Врата Печати. Осталось два шага до финала.»',
    ravenAftermathEn: '“The lake waters grow still. Beyond the mist glows the rift—the Gates of the Seal. Two steps remain.”'
  },
  9: {
    heroReply: '«Отступи, Страж! Я иду к Владыке Пепельного Кургана!»',
    heroReplyEn: '“Stand aside, Warden! I am going to the Lord of the Ash Kurgan!”',
    bossLastWords: '«Ты достоин... Сердце Кургана ждёт... Пусть твоя воля окажется крепче воли Первого Князя...»',
    bossLastWordsEn: '“You are worthy... The Heart of the Kurgan awaits... May your will prove stronger than the First Prince’s...”',
    ravenAftermath: '«Врата распахнулись! Последний бой впереди — в самом Сердце Кургана. Я останусь с тобой до конца.»',
    ravenAftermathEn: '“The Gates swing wide! The final battle lies ahead—in the very Heart of the Kurgan. I stay with you to the end.”'
  },
  10: {
    heroReply: '«Твоя жажда вечности сожгла этот мир, Первый Князь. Пора вернуть его живым!»',
    heroReplyEn: '“Your thirst for eternity burned this world, First Prince. Time to return it to the living!”',
    bossLastWords: '«Пепел... остывает... Неужели смерть... и правда милосерднее вечного огня?..»',
    bossLastWordsEn: '“The ash... grows cool... Could death... truly be kinder than eternal flame?..”',
    ravenAftermath: '«Свершилось... Печать снова в твоих руках. Пришло время решить судьбу этих земель.»',
    ravenAftermathEn: '“It is done... The Seal rests in your hands once more. Now decide the fate of these lands.”'
  }
};

export const RAVEN_EPILOGUE = {
  light: {
    ru: '«Кар-р... Тёплый ветер! Впервые за сто лет я чувствую запах сосновой смолы, а не гари. Моя вахта окончена, друг мой. Лечу к солнцу...»',
    en: '“Caw... A warm wind! For the first time in a century I smell pine resin instead of smoke. My watch is ended, my friend. I fly toward the sun...”'
  },
  dark: {
    ru: '«Ты взял венец, о котором я предупреждал... Пусть пепел служит тебе, новый Владыка. Но помни: однажды придёт другой путник.»',
    en: '“You claimed the crown I warned you against... May the ash obey you, new Lord. Yet remember: one day, another traveler will come.”'
  },
  balance: {
    ru: '«Не свет и не тьма — равновесие. Старые боги одобрили бы твой шаг. Прощай, Хранитель Межи... мы ещё встретимся на перекрёстках судьбы.»',
    en: '“Neither light nor dark—balance. The old gods would approve. Farewell, Warden of the Threshold... we shall meet again at fate’s crossroads.”'
  }
};
