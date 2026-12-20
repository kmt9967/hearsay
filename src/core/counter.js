// What the people behind the counters say: when you come in (the first time, or again), when you buy, when you cannot pay,
// and, at the SHOP, in the barber's chair. A regular is remembered: the visits are counted in the save, and a purchase
// leaves a small good memory with whoever served you (will.js), which colours how they talk to you everywhere else.
export const KEEP = 'keep'; // the Drowned Bell's landlord: not one of the 27, a voice of his own
/** Everyone who serves but is not one of the 27: the landlord, and the staff of the east districts. They have no part in the
 *  rumours. What they remember is you: how often you came, and how often you bought (the save's `visits` and `custom`). */
export const HANDS = {
  keep: { room: 'bar', name: 'the landlord' },
  dot: { room: 'diner', name: 'Dot' },
  gus: { room: 'grocer', name: 'Gus' },
  vera: { room: 'grand', name: 'Miss Vera' },
  sal: { room: 'outfit', name: 'Sal' },
  nico: { room: 'catch', name: 'Nico' },
};
export const handIn = (room) => Object.keys(HANDS).find((id) => HANDS[id].room === room) ?? null;
export const COUNTER = {
  dot: {
    first: [
      'Sit wherever you like, honey. The coffee never stops.',
      'New in town? Then you want the burger. Everybody starts with the burger.',
    ],
    back: ['Hello again, honey. Same stool?', 'Back already? I must be doing something right.'],
    regular: [
      'There is my regular. I started your order when I saw you cross the street.',
      'You again! I ought to put your name on that stool.',
    ],
    wary: [
      'I hear things at this counter, honey. Your name comes up a lot. Eat, and keep your hands where I can see them.',
      'Folks say you burned that ferry. Folks say a lot. Sit down.',
    ],
    sold: ['Here you go, honey. Careful, it is hot.', 'Eat up. You look like you have had a day.'],
    short: ['Oh, honey. You are a little short. Come back when you are flush.'],
  },
  gus: {
    first: [
      'Morning, noon or night, it is all fresh. Mostly.',
      'Welcome to Freshway. Baskets are by the door, if anyone ever brought one back.',
    ],
    back: ['Back for more? The apples came in today.', 'Hello again. Find everything all right?'],
    regular: ['My best customer. Do not tell my wife I said that.', 'You keep this place open, you know that?'],
    wary: [
      'People are talking about you, friend. Pay first this time.',
      'My wife says I should not serve you. My wife does not run the till.',
    ],
    sold: ['Thank you kindly. Mind the step.', 'There you are. Keep the bag.'],
    short: ['That is not quite enough, friend. I have a family to feed.'],
  },
  vera: {
    first: ['Welcome to the Grand. Shall I find you a room?', 'Good day. You will find we are very quiet, and very discreet.'],
    back: ['Welcome back. Your usual floor?', 'A pleasure to see you again.'],
    regular: ['Welcome home. I have kept your room as you like it.', 'Our favourite guest. The bed is already turned down.'],
    wary: [
      'Your name was mentioned in the lobby. Not kindly. We are, of course, discreet.',
      'I must ask you to settle in advance. You understand. People talk.',
    ],
    sold: ['Top of the stairs, second on the left. Sleep well.', 'Here is your key. Nobody will disturb you.'],
    short: ['I am sorry. The Grand does not give credit. Not even to nice people.'],
  },
  sal: {
    first: [
      'Come in, look around. If it fits, it is yours. If it does not, I have a needle.',
      'Clothes on the left, haircuts on the right. I do both, so be patient.',
    ],
    back: ['You are back! Let me look at you. Yes, we can do better.', 'Good to see you. Something new, or something different?'],
    regular: [
      'I put something aside for you. I had a feeling you would come.',
      'Half of what you are wearing came from me. It shows.',
    ],
    wary: [
      'You are the one they all talk about! Sit, sit. A new coat and nobody will know you.',
      'They describe your clothes all over town, you know. I can fix that.',
    ],
    sold: ['Look at you. Like a different person.', 'Good choice. I nearly kept that one myself.'],
    short: ['Not today, my friend. Come back with a few more crowns.'],
    chair: ['Take a seat. Short, or very short?', 'Hold still, and tell me everything.'],
    cut: ['There. Ten years younger.', 'Clean and sharp. Go and show somebody.'],
  },
  nico: {
    first: ['Welcome to the Oyster Shack. If it swims, I cook it.', 'Sit by the window. The sea is free, the fish is not.'],
    back: ['My friend! The chowder is better today.', 'Back again. You have good taste.'],
    regular: ['For you, the best table. It is the only table, but it is yours.', 'I saw you coming. The pan is already hot.'],
    wary: [
      'So you are the one with the ferry. I liked that ferry. Sit at the back.',
      'People say you did it. I say, let them eat first and judge later.',
    ],
    sold: ['Enjoy. Do not ask what is in the chowder.', 'Fresh this morning. I argued with the fisherman myself.'],
    short: ['No, no. The fish costs money, and so do I.'],
  },
  marlo: {
    first: [
      'Come in, come in. Coats on the left, everything else on the right, and the chair at the back is for haircuts.',
      'A new face. Let me guess your size before you tell me.',
    ],
    back: [
      'Back again. I knew that coat would bring you round.',
      'My favourite customer. Do not tell the others.',
      'You again. Good. I have something new on the rail.',
    ],
    sold: [
      'It suits you. I would not say so if it did not.',
      'Wear it well. And keep it out of the rain.',
      'There. Nobody will know you from across the street.',
    ],
    short: [
      'You are a little short, love. Come back when the pockets are heavier.',
      'Not on credit, I am afraid. Not even for you.',
    ],
    chair: [
      'Sit, sit. Tell me what you want, then let me do what I think is best.',
      'Head still, please. I only have the one pair of good scissors.',
    ],
    cut: ['There. A new head on the same shoulders.', 'Look at that. Your own mother would walk past you.'],
  },
  odile: {
    first: ['Sit anywhere. The coffee is hot and the fish was swimming this morning.', 'You came in. Good. Now eat something.'],
    back: ['There you are again. The usual?', 'Back for more of my cooking? You are braver than you look.'],
    sold: ['There you are. Eat it while it is hot.', 'On the house. No, I am joking. But I thought about it.'],
    short: ['You cannot pay for that, can you. Sit down, I will find you some bread.'],
  },
  keep: {
    first: ['What will it be, stranger?', 'You are the one they all talk about. Your money is good here.'],
    back: ['Back again. Same as before?', 'You are getting to be a regular. Do not make a habit of it.'],
    sold: ['There you go.', 'Mind the head on it.'],
    short: ['No coin, no pint. That is the rule.'],
  },
  osei: {
    first: ['Come in and sit. Tell me where it hurts.', 'If it is not bleeding, you can wait your turn.'],
    back: ['You again. What did you do this time?', 'Let me guess. You fell over something.'],
    sold: ['Hold still. There. You will mend.', 'Rest a while, and stop running into things.'],
    short: ['It costs eight crowns. I am sorry. The clinic does not run on kindness.'],
  },
  juno: {
    first: ['The Saltmarrow Bell. If you have a story, I have a notebook.', 'Mind the ink. The press bites.'],
    back: ['Back with something for me?', 'Every time you walk in here, I get a better story.'],
  },
  // The Warden Post's front desk: whichever warden is off their beat.
  w1: {
    first: [
      'Front desk. Say what you came to say, and say it plainly.',
      'You walked in here of your own accord. That is a first.',
    ],
    back: ['You again. Sit, or speak.', 'Back at my desk. Has something come back to you?'],
    sold: [
      'Paid and written off. Keep it that way.',
      'That is settled, as far as the wardens go. The town will talk as it likes.',
    ],
    short: ['That is not enough to cover it. Come back when it is.'],
  },
  w2: {
    first: ['Warden Post. What is it?', 'Wipe your feet. Now, what do you want?'],
    back: ['Twice in one week. People will think we are friends.', 'What now?'],
    sold: ['Settled. Do not make me write your name again.', 'Done. The book is closed on it.'],
    short: ['You are short. The fine is the fine.'],
  },
  w3: {
    first: ['Come in. If you have something to tell us, I am listening.', 'Take your time. Nobody is going to grab you in here.'],
    back: ['Hello again. What can I do for you?', 'Back again. Good. Talking is better than running.'],
    sold: ['Thank you. That took more nerve than most have.', 'It is settled. Go on, and mind how you go.'],
    short: ['It is a little more than you have. Come back when you can.'],
  },
  w4: {
    first: ['Evening. Or morning. I lose track at this desk.', 'You are the stranger. I was wondering when you would turn up.'],
    back: ['You are back. Sit down if you like.', 'Hello again. Quiet night so far.'],
    sold: ['There. Paid and done.', 'All square. Off you go.'],
    short: ['Not quite enough, I am afraid.'],
  },
  bram: {
    first: ['Mind the lift. And do not touch anything that is dripping.', 'Customers wait outside, usually. But come in.'],
    back: ['You again. What have you broken?', 'If it is the van, I do not want to hear it.'],
  },
};
/** The line for this moment, the same one for the same visit. */
export function counterLine(id, what, n = 0) {
  const l = COUNTER[id]?.[what];
  return l ? l[n % l.length] : null;
}
