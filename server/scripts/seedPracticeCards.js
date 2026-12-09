import mongoose from 'mongoose';
import dotenv from 'dotenv';
import User from '../models/User.js';
import PracticeCard from '../models/PracticeCard.js';
import { dedupeKey } from '../practice/dedupe.js';

const PHRASES = [
  {
    english: 'I heard that she was working at that place.',
    spanish: 'Oí que ella trabajaba en ese lugar.',
  },
  {
    english: 'Listen, I have more than ten.',
    spanish: 'Escucha, tengo más de diez.',
  },
  {
    english: "My car doesn't look like the picture.",
    spanish: 'Mi coche no se parece a la foto.',
  },
  {
    english: "I don't want them to hear the boat.",
    spanish: 'No quiero que oigan el barco.',
  },
  {
    english: 'I work now where she used to work.',
    spanish: 'Yo trabajo ahora donde ella trabajaba.',
  },
  {
    english: "She never hears anything, I don't know how it's possible.",
    spanish: 'Nunca oye nada, no sé cómo es posible.',
  },
  {
    english: "Hey, work! It's not so difficult.",
    spanish: '¡Oye, trabaja! No es tan difícil.',
  },
  {
    english: "She listens to everyone and that's why she works here.",
    spanish: 'Ella escucha a todos y por eso trabaja aquí.',
  },
  {
    english: '(Formal) Listen! That plane is longer than I thought.',
    spanish: '¡Oiga! Ese avión es más largo de lo que creía.',
  },
  {
    english: 'Hey! Have you heard the train?',
    spanish: '¡Oye! ¿Has oído el tren?',
  },
  {
    english: 'He has to listen to me, the movie is not good.',
    spanish: 'Me tiene que escuchar, la película no es buena.',
  },
  {
    english: "(Plural) Listen! I'm working, so I'll be the third one (f).",
    spanish: '¡Oigan! Estoy trabajando, así que seré la tercera.',
  },
  {
    english: 'There are more than two planes in the air.',
    spanish: 'Hay más de dos aviones en el aire.',
  },
  {
    english: 'I listened to him because he looks like me.',
    spanish: 'Lo escuché porque se parece a mí.',
  },
  {
    english: 'She heard you work in a small place.',
    spanish: 'Oyó que trabajas en un lugar pequeño.',
  },
  {
    english: 'I want her to listen to me, this is the fourth time I say it.',
    spanish: 'Quiero que me escuche, esta es la cuarta vez que lo digo.',
  },
  {
    english: "It's easy to work here the second time.",
    spanish: 'Es fácil trabajar aquí la segunda vez.',
  },
  {
    english: '(Formal) Listen! She is older than what you want.',
    spanish: '¡Escuche! Ella es mayor de lo que usted quiere.',
  },
  {
    english: "Maybe they will listen, but I don't think they will do it.",
    spanish: 'Quizás escuchen, pero no creo que lo hagan.',
  },
  {
    english: "You never hear what I hear, but I don't care, I want her to hear it.",
    spanish: 'Nunca oyes lo que yo oigo, pero no me importa, quiero que ella lo oiga.',
  },
  {
    english: "(Plural) Listen! He doesn't look like me, he isn't strong.",
    spanish: '¡Escuchen! Él no se parece a mí, no es fuerte.',
  },
  {
    english: 'Listen to me! I want to go.',
    spanish: '¡Escúchame! Quiero ir.',
  },
];

function readArgs(argv) {
  let email = '';
  let commit = false;
  for (let index = 2; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--commit') {
      commit = true;
    } else if (arg === '--email') {
      email = argv[index + 1] || '';
      index += 1;
    } else if (arg.startsWith('--email=')) {
      email = arg.slice('--email='.length);
    } else {
      throw new Error(`Unknown argument "${arg}".`);
    }
  }
  return { email: email.trim().toLowerCase(), commit };
}

function safeMessage(error) {
  const message = String(error?.message || error);
  if (/mongodb(\+srv)?:\/\//i.test(message)) return 'Database request failed.';
  return message;
}

function printReport({ commit, created, skipped }) {
  console.log(`Read: ${PHRASES.length}`);
  console.log(`${commit ? 'Created' : 'Would create'}: ${created.length}`);
  console.log(`Skipped as duplicates: ${skipped.length}`);
  if (created.length) {
    console.log(commit ? 'Created phrases:' : 'Would create:');
    for (const phrase of created) {
      console.log(`- ${phrase.english}`);
      console.log(`  ${phrase.spanish}`);
    }
  }
  if (skipped.length) {
    console.log('Skipped duplicates:');
    for (const phrase of skipped) {
      console.log(`- ${phrase.english}`);
    }
  }
}

async function main() {
  const { email, commit } = readArgs(process.argv);
  if (!email) {
    throw new Error('Pass --email for the admin account. Nothing was written.');
  }

  dotenv.config();
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is not set. Nothing was written.');
  }

  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOne({ email });
  if (!user) {
    throw new Error(`No user found for ${email}. Nothing was written.`);
  }
  if (!user.isAdmin) {
    throw new Error(`${email} is not an admin. Nothing was written.`);
  }

  const created = [];
  const skipped = [];
  for (const phrase of PHRASES) {
    const key = dedupeKey(user._id, phrase.english, phrase.spanish);
    const existing = await PracticeCard.findOne({ user: user._id, dedupeKey: key }).select('_id');
    if (existing) {
      skipped.push(phrase);
      continue;
    }
    if (!commit) {
      created.push(phrase);
      continue;
    }
    await PracticeCard.create({
      user: user._id,
      english: phrase.english,
      spanish: phrase.spanish,
      source: 'import',
      reviewCount: 0,
      ease: 2.5,
      introducedAt: null,
      suspended: false,
      dedupeKey: key,
    });
    created.push(phrase);
  }

  printReport({ commit, created, skipped });
  if (!commit) console.log('Dry run. Nothing was written.');
}

main()
  .catch((error) => {
    console.error(safeMessage(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
