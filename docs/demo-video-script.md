# Demo video script (about 4 minutes 20 seconds)

Contest rules for the video: 3–5 minutes, MP4, at most 100 MB, clear audio and visuals.

The video tells one story: a teacher photographs a textbook graph, and a blind student
hears it, explains it and gets help.

## Before you record

1. Stop the app if it is running (Ctrl+C in its Terminal). Then start it with Gemini on
   for both the photo and the assistant:

   ```powershell
   py run.py --live --live-tutor
   ```

2. Open http://127.0.0.1:5173/#/teacher in **Chrome**. The line under the menu must say
   **Gemini extraction configured · Gemini tutor configured**.
3. **Sign in before recording.** Never show the password or the Terminal in the video.
4. Do the whole demo once as practice. The first time, Chrome may download its language
   pack, which can take a few minutes. If the Hindi and Kannada words are not filled in,
   type them yourself, and say "Lessons can have Hindi and Kannada words too" instead.
5. After practising, open the practice graph, unlock it and delete it, so only one new
   graph is in the list when you record.
6. On the student page, choose **English**, **App voice: on**, **Speed: normal** and
   **Table mode: off**. Close the practice invitation if it appears.
7. Turn off notifications, hide bookmarks and close other tabs. Set Chrome's zoom to
   125% so the words are easy to read.
8. Record the **computer's sound** as well as your microphone. Make a 10-second test first
   and check that you can hear the graph's notes.

**Most important rule: stop talking whenever the app is speaking or playing.** The sound
is the best part of the demo.

## The script

### 1. The problem — 0:00 to 0:25

**Show:** the student page, with the logo at the top.

**Say:**
> "When did the cyclist stop? If you can see this graph, it takes one second. If you are
> blind, you usually have to wait for someone to describe it, and then they have done the
> thinking for you.
>
> This is Drishti AI. It lets students hear a graph, and explain it themselves."

### 2. The teacher adds a graph — 0:25 to 1:25

| Do | Say |
|---|---|
| Click **Teacher**. Click **Choose a photo** and pick `backend/samples/photo.jpg`. | "The teacher takes a photo of a textbook page. This one is tilted, with a shadow across it." |
| In **Question for your students**, paste: `When did the cyclist stop, and how do you know?` | "They add a question for the class." |
| Click **Upload and read**. Cut the waiting time when editing. | "Gemini reads the photo: the title, both axes, the units and every point." |
| On the review page, scroll slowly from the photo to the **Readings** table. | "Here is what it found. All seven readings, from a tilted photo." |
| Show the **हिन्दी** and **ಕನ್ನಡ** tabs. Click **Save changes**. | "The Hindi and Kannada words are filled in too, for the teacher to check." |
| Tick the box under **Save and lock**. Click **Lock for students**. | "AI can make mistakes. So nothing reaches a student until a teacher has compared it with the photo and locked it." |

### 3. The student hears the graph — 1:25 to 2:10

| Do | Say |
|---|---|
| Click **Student**. In **Graph**, choose the new one: **Fig. 3 Distance-time graph of a cyclist**. | "Now I am the student. I will use only the keyboard." |
| Click once on the graph, then press **I**. Let it speak. | *(silent)* |
| After it finishes: | "Higher distance, higher note. Listen for where the cyclist stops." |
| Press **Space**. Let the whole graph play. | *(silent)* |
| After it finishes: | "The note climbs, stays level, then climbs again. With headphones, it also moves from left to right." |
| Press **→** a few times, up to 40 seconds. | *(silent, let it read the values)* |

### 4. The AI Voice Assistant — 2:10 to 3:25

Press **M** to speak the first answer if your microphone works well. If not, type it.
Press **Enter** to send each one.

| Do | The assistant replies | Say afterwards |
|---|---|---|
| Click the robot, **AI Voice Assistant**. | | "This student makes a very common mistake." |
| `The cyclist moved at a steady speed because the sound stayed the same.` | "Which quantity does the pitch stand for here? Check the y-axis." | "It did not give the answer. It found the mistake and asked one question." |
| `Who invented the bicycle?` | "I can only help with this graph. Your question is: When did the cyclist stop, and how do you know?" | "Gemini understands this is a different topic, and the assistant brings the student back." |
| `The cyclist stopped from 30 to 50 seconds because the distance stayed 150 metres.` | "Your reasoning and the two readings agree with the verified graph. Well done! …" | "Now the student has explained it, with two readings as evidence. The answer is checked against the teacher's locked table, so the AI cannot invent a number." |

### 5. Their own language — 3:25 to 3:50

| Do | Say |
|---|---|
| Change **Language** to **ಕನ್ನಡ**. | "The same lesson works in Kannada…" |
| Ask: `40 ಸೆಕೆಂಡ್‌ನಲ್ಲಿ ದೂರ ಎಷ್ಟು?` Let it reply. | *(silent)* |
| Change **Language** to **हिन्दी** and show the page. | "…and in Hindi." |

### 6. Why it can grow, and the ending — 3:50 to 4:20

**Show:** go back to **English**, and open the **Graph** list to show the ten lessons.

**Say:**
> "Ten Class 9 Motion lessons are built in, and a teacher can add more with just a photo.
> The lessons and hints can run on one ordinary school computer.
>
> In our latest test, on fifty simulated photos, forty-one were handled correctly. Our next
> step is a pilot with students.
>
> Drishti AI. Hear a graph. Explain what happened."

## If something goes wrong

- **Gemini is busy:** press **Try reading again** on the review page. Check your internet.
- **A reading is wrong:** correct it, save, and keep it in the video. It shows why the
  teacher's check matters.
- **An assistant reply is different:** check that you typed the sentence exactly as above.
- **No Kannada or Hindi sound:** check the internet and the computer's clock. The
  replies also appear on the screen.

## Say only what is true

- Do not say that students have already tested it, or that it improves marks. The pilot is
  **planned**, not done.
- Do not say it reads every graph. It reads **one line made of straight parts**.
- Do not say it has been tested with a screen reader, unless you have done that by then.
- The sample photo is a computer-made picture of a textbook page. If you want to call it a
  real photo, print the page and take one yourself.

## Before you upload

- [ ] Between 3 and 5 minutes long
- [ ] MP4, under 100 MB
- [ ] The voice and the graph's notes are both easy to hear
- [ ] No password, Terminal, email address or student name can be seen
- [ ] A person who has never seen the app understands it
