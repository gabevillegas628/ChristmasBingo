# Fun Old-Fashioned Family Bingo

Live bingo for Christmas Eve. Everyone opens the link on their phone and gets a
house with 24 random windows such as "Grandma gets tangled in the lights". See it
happen, tap the window, and it lights up on every board that has it. Five in a
row lights up the whole house.

## Playing

1. Start a new game. You are the host.
2. Share the link, the QR code or the five-letter code.
3. Use **Change names and actions** to edit the lists, then **Deal the boards**.
4. For another round, open **Host menu**, then **Settings and new boards**.

Before each card opens, a note explains that names and actions are matched at
random.

Nobody gets windows about themselves, as long as their name in the game matches
the one in the names list. Only the person who lit a window, or the host, can
undo it. Typing the name of someone already playing lets you pick up their board
on another device, host included: there are no passwords.

## Running

    npm install
    npm start        # http://localhost:3000
    npm test

The starting actions are in `defaults.js`. Set `FAMILY_NAMES` to a comma-separated
list to start every game with your own names, and `KID_NAMES` to say which of
them are kids. Kids only get actions marked Kids or Anyone, and adults only get
ones marked Adults or Anyone. The host can change both in the settings. Games are saved to
`games.json` in `DATA_DIR`, or in the attached Railway volume, and are deleted
after 30 days without activity. Run a single instance: games live in its memory.
