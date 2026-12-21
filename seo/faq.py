# Plain, true answers. Used on the FAQ page, the home page's structured data and each occasion page.
FAQ = [
 ("What is Always Yours,?", "Always Yours, (alwaysyours.io) makes digital keepsakes and invitations. A keepsake is a sky of stars: each star holds a kind line you wrote for one person, music plays, and they can open it again for years. An invitation holds the date, place, map, music and reminders in one link."),
 ("How much does Always Yours, cost?", "A single card with music, a photo, your voice and more is £2.99. Or a plan is £1.99 a week or £21.99 a quarter, with unlimited updates, and cancelling is always free. Opening a card or invitation is always free for the person who receives it."),
 ("Does the person I send it to need an app or an account?", "No. They open a link on any phone or computer. Nothing to download and no sign-up."),
 ("Can you read what I write?", "No. What you write is locked, and only people who have the link can open it. The website holds locked text it cannot read."),
 ("Can I change a keepsake after I have sent it?", "Yes, on a paid plan. Updates are unlimited, so the same keepsake can grow with new stars each year instead of sending a new card."),
 ("What happens if I stop paying?", "Keepsakes you have already sent keep working. A plan only covers sending new ones."),
 ("How many cards can I send?", "The weekly plan covers 5 sends a week and the quarterly plan 60 sends a quarter. Opening and viewing a keepsake is never limited."),
 ("Which languages does it come in?", "English, Arabic, Bengali, Spanish, French, Hindi, Indonesian, Portuguese, Russian, Turkish, Urdu and Chinese."),
 ("What occasions can I make a keepsake for?", "Birthday, a wedding, a new baby, Christmas, New Year, Eid, Diwali, Hanukkah, Mother's Day, Father's Day, congratulations, thank you, sorry, I miss you, I appreciate you, good morning, good night and gifts."),
 ("What can an invitation do?", "It shows the date, place and map, plays music, lets guests reply yes or no with a tap, adds the event to their calendar and can remind them until they reply. A host can have up to 100 replies per invitation and can send updates later."),
 ("Can I get reminders for birthdays and other dates?", "Yes. 'My people' keeps your people's special dates and reminds you on your phone, so you can open a ready-made greeting for each one. On an iPhone, add the site to your Home Screen first."),
 ("Can I try a keepsake before I send it?", "Yes. You can preview it, and you can send yourself a test link to see exactly what the other person will see."),
]
def kfaq(occ):
    return [
     ("What is a %s keepsake?" % occ, "A %s keepsake is a digital gift made of stars. Each star hides a line you wrote, music plays, and they can open it again whenever they like." % occ.lower()),
     ("How much is a %s keepsake?" % occ.lower(), "A single card is £2.99, with music, a photo and your voice. Or send more on a plan: 5 a week for £1.99, or 60 a quarter for £21.99."),
     ("Do they need an app to open it?", "No. They open a link on any phone or computer."),
    ]
def ifaq(kind):
    return [
     ("How does a %s invitation work?" % kind.lower(), "You add the details, then send one link. Guests see the date, place and map and reply with a tap, and you see who is coming."),
     ("Do guests need an account to reply?", "No. They open the link and tap yes or no. They can add the event to their calendar and ask to be reminded."),
     ("How many guests can reply?", "Up to 100 replies per invitation, and you can send everyone an update later."),
    ]
