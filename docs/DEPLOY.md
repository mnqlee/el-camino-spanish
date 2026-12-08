# El Camino setup guide, one step at a time

Do every step in order. Each step is one action.
When a step says **Copy this**, copy the text in the gray box exactly, then do the next step to paste it.

**Copy and paste keys**
- Windows: copy is **Ctrl + C**, paste is **Ctrl + V**, select all is **Ctrl + A**
- Mac: copy is **Cmd + C**, paste is **Cmd + V**, select all is **Cmd + A**

**What you need:** a computer (Windows or Mac) with the **Chrome** browser, about 45 minutes, and your phone nearby.

**Your GitHub name:** this guide uses **mnqlee**. If your GitHub name is different, type your name wherever you see `mnqlee`.

---

## Part 0. Make a notes file (2 minutes)

You will collect 4 things along the way. A notes file keeps them in one place.

1. **Windows:** click the Start button, type `Notepad`, press **Enter**.
   **Mac:** press **Cmd + Space**, type `TextEdit`, press **Enter**, then click **New Document**.
2. **Copy this:**
```
1. Firebase address:
2. App address: https://mnqlee.github.io/el-camino-spanish/
3. API key:
4. Tutor address:
```
3. Click inside the empty notes window.
4. Paste.
5. Leave this window open the whole time.

---

## Part 1. Unzip the app (2 minutes)

1. Find the file **el-camino-v11-repo.zip** in your Downloads folder.
2. **Windows:** right-click it, click **Extract All…**, then click **Extract**.
   **Mac:** double-click it.
3. A folder named **el-camino-spanish** appears. Inside it is another folder also named **el-camino-spanish**.
4. Open the folders until you see files named **index.html**, **app.js** and **storage.js**. Leave this window open.

---

## Part 2. Firebase: where everyone's progress is saved (10 minutes)

1. Open **Chrome**.
2. Click the address bar at the top.
3. **Copy this:**
```
https://console.firebase.google.com
```
4. Paste it into the address bar and press **Enter**.
5. Sign in with your Google account if asked.
6. Click **Create a project** (it may say **Get started with a Firebase project** or **Add project**).
7. Click the **project name** box.
8. **Copy this:**
```
el-camino
```
9. Paste it into the project name box.
10. If a box asks you to accept the Firebase terms, check it.
11. Click **Continue**.
12. On the Google Analytics page, click the switch so it turns **off** (gray).
13. Click **Create project**.
14. Wait until it says **Your new project is ready**. Click **Continue**.
15. On the left side, click **Build** (if you don't see it, click the **☰** icon at the top left first).
16. Click **Realtime Database**.
17. Click **Create Database**.
18. Click the location dropdown and choose **Singapore (asia-southeast1)**.
19. Click **Next**.
20. Click **Start in locked mode**.
21. Click **Enable**. Wait for the database page to open.
22. Click the **Rules** tab near the top.
23. Click inside the big rules box.
24. Press **select all** (Ctrl + A or Cmd + A).
25. Press **Delete** on your keyboard. The box is now empty.
26. **Copy this:**
```
{
  "rules": {
    "camino": {
      ".read": true,
      ".write": true
    }
  }
}
```
27. Paste it into the empty rules box.
28. Click **Publish**.
29. If a warning appears about open rules, click **Publish** again.
30. Click the **Data** tab near the top.
31. At the top of the data box is a web address with a little **copy** icon (two overlapping squares) next to it. Click that copy icon.
    (No icon? Click and drag across the whole address, from `https` to the end, then copy.)
32. Go to your notes file.
33. Click right after **1. Firebase address:** and press the **space bar** once.
34. Paste.
35. Check it: it starts with `https://` and ends with `.firebasedatabase.app` or `.firebaseio.com`.

---

## Part 3. GitHub: where the app lives (10 minutes)

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://github.com/new
```
3. Paste it into the address bar and press **Enter**.
4. Sign in if asked. (No account? Click **Sign up**, make one, then come back to step 1.)
5. Click the **Repository name** box.
6. **Copy this:**
```
el-camino-spanish
```
7. Paste it into the Repository name box.
8. Make sure **Public** is selected.
9. Leave every other option alone.
10. Click **Create repository** (green button at the bottom).
11. On the next page, find the sentence that says **…or uploading an existing file** and click the words **uploading an existing file**.
12. Go to the folder window from Part 1, step 4 (the one showing index.html).
13. Click any file in that folder once.
14. Press **select all** (Ctrl + A or Cmd + A). Everything in the folder is highlighted, including the folders named fonts, src, build, docs and worker.
15. Drag all of it onto the Chrome page, onto the area that says **Drag files here**.
16. Wait until every file is listed and nothing says "uploading".
17. Scroll down and click **Commit changes** (green button).
18. Wait for the page to show your files.
19. Click **Settings** (top of the page, on the right, with a gear icon).
20. In the left menu, click **Pages**.
21. Under **Source**, make sure it says **Deploy from a branch**.
22. Under **Branch**, click the button that says **None** and choose **main**.
23. Leave the folder button set to **/ (root)**.
24. Click **Save**.
25. Wait 2 minutes, then click your browser's reload button.
26. A box at the top says **Your site is live at https://mnqlee.github.io/el-camino-spanish/**. That matches line 2 of your notes.

---

## Part 4. Connect the app to Firebase (3 minutes)

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://github.com/mnqlee/el-camino-spanish/edit/main/firebase-config.js
```
3. Paste it into the address bar and press **Enter**. The settings file opens for editing.
4. Find the line that says `databaseURL: "",`
5. Click exactly between the two quote marks `""` on that line, so the blinking cursor sits between them.
6. Go to your notes file.
7. Select only the Firebase address on line 1 (start at `https`, drag to the end of the address).
8. Copy it.
9. Go back to the GitHub page.
10. Paste. The line now looks like `databaseURL: "https://el-camino-...app",`
11. Check: there is still one quote mark before `https` and one after the address, followed by a comma.
12. Click **Commit changes…** (green button, top right).
13. In the box that opens, click **Commit changes** again.
14. Wait 1 minute.

---

## Part 5. Check it and put it on every device (10 minutes)

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://mnqlee.github.io/el-camino-spanish/
```
3. Paste it into the address bar and press **Enter**. El Camino opens.
4. Look at the bottom of the screen. There should be **no yellow box** that says "Saving on this device only".
   (If you see it, redo Part 4 and check the quote marks.)
5. The screen asks **¿Quién va a practicar?** Tap the navy **Papá** passport.
6. Tap the **Pase de abordar · Misión de hoy** card.
7. Tap **I said it ✓** for each phrase.
8. Tap **Collect**.
9. Go back to the Firebase tab (Part 2), click the **Data** tab, and click reload. You should now see **camino** in the data box. That means saving works.

**On each iPhone or iPad:**

10. Open **Safari**.
11. Type the app address from line 2 of your notes into the address bar and go.
12. Tap the **Share** button (a square with an arrow pointing up).
13. Scroll down and tap **Add to Home Screen**.
14. Tap **Add**.

**On each Android phone or tablet:**

15. Open **Chrome**.
16. Type the app address from line 2 of your notes into the address bar and go.
17. Tap the **⋮** (three dots) at the top right.
18. Tap **Add to Home screen**, then **Add**.

**First time on each device:**

19. Open **El Camino** from the home screen.
20. The screen asks **¿Quién va a practicar?** and shows four passports: Papá (navy), Milani (mint), Madison (pink), Liam (yellow, his baseball stadium).
21. **Shared phone or iPad** (Monse's phone, the girls' iPad): leave **Solo yo uso este dispositivo** unticked. The app asks who is practicing every time it opens, and again after 10 minutes away.
22. **A device only one person uses** (your phone): tick **Solo yo uso este dispositivo**, then tap your passport. It opens straight to you from now on. To change it, tap **CAMBIAR** at the top right.
23. Tap **Prueba de nivel** and take the placement test. Sit with Liam for his.
24. The first time someone taps a microphone button, the phone asks to use the microphone. Tap **Allow**.
25. The speaker button next to **CAMBIAR** turns the sounds on or off on that device.

The app is now working for the whole family. Part 6 turns on the AI tutor.

---

## Part 6. Turn on the AI tutor (15 minutes)

### 6A. Claim the API credits that come with your Max plan

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://claude.ai/settings/billing
```
3. Paste it into the address bar and press **Enter**.
4. Find the section about **API credits** (it may say **Claim credits** or **Link Console organization**).
   If it isn't there yet: new Max subscribers can claim after 7 days on the plan. Finish 6B to 6E later and come back.
5. Click the button to claim or link.
6. If it asks you to create a Claude Console organization, follow its prompts and name it `El Camino`.
7. Accept the terms when asked. The credits appear in your Console within a few days.

### 6B. Create your API key

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://platform.claude.com/settings/keys
```
3. Paste it into the address bar and press **Enter**. Sign in with the same account if asked.
4. Click **Create Key**.
5. Click the name box.
6. **Copy this:**
```
el-camino
```
7. Paste it into the name box.
8. Click **Create** (or **Add**).
9. A long key starting with `sk-ant-` appears. Click the **copy** icon next to it.
   It is shown only once. Do not close this box until step 12 is done.
10. Go to your notes file.
11. Click right after **3. API key:**, press the **space bar** once.
12. Paste.
13. Optional: in the Console's left menu, click **Limits** and set a monthly spend limit, for example `25`.

### 6C. Create the tutor on Cloudflare

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://dash.cloudflare.com/sign-up/workers-and-pages
```
3. Paste it into the address bar and press **Enter**.
4. Sign up with your email (or sign in if you already have an account).
5. In the left menu, click **Workers & Pages** (it may be under **Compute (Workers)**).
6. Click **Create** (or **Create application**).
7. Click **Start with Hello World!** (or **Create Worker**), then **Get started** if shown.
8. Click the name box. Select all and delete what's there.
9. **Copy this:**
```
elcamino-tutor
```
10. Paste it into the name box.
11. Click **Deploy**.
12. Click **Edit code**. A code editor opens.
13. Open a **new Chrome tab** (Ctrl + T or Cmd + T).
14. **Copy this:**
```
https://github.com/mnqlee/el-camino-spanish/blob/main/worker/worker.js
```
15. Paste it into the new tab's address bar and press **Enter**. The tutor code shows.
16. Above the code, on the right, click the **copy** icon (two overlapping squares, "Copy raw file").
17. Go back to the Cloudflare tab.
18. Click inside the code editor (the big area with code).
19. Press **select all** (Ctrl + A or Cmd + A).
20. Press **Delete**. The editor is empty.
21. Paste. The tutor code fills the editor.
22. Click **Deploy** (top right).
23. Click the **back arrow** (top left, next to the name `elcamino-tutor`) to return to the Worker's page.
24. Click the **Settings** tab.
25. Find **Variables and Secrets** and click **+ Add**.
26. Click the **Type** dropdown and choose **Secret**.
27. Click the **Variable name** box.
28. **Copy this:**
```
ANTHROPIC_API_KEY
```
29. Paste it into the Variable name box.
30. Go to your notes file and copy the API key from line 3 (start at `sk-ant-`, drag to the end).
31. Go back to Cloudflare and click the **Value** box.
32. Paste.
33. Click **+ Add variable** (a second row appears).
34. Leave **Type** as **Text**.
35. Click the second **Variable name** box.
36. **Copy this:**
```
ALLOWED_ORIGINS
```
37. Paste it into that Variable name box.
38. Click the second **Value** box.
39. **Copy this:**
```
https://mnqlee.github.io
```
40. Paste it into that Value box. (Nothing after `.io`. No slash, no `/el-camino-spanish`.)
41. Click **Deploy** (or **Save and deploy**).
42. Near the top of the Worker's page, find the address that ends in `.workers.dev`. Click the copy icon next to it (or drag across it and copy).
43. Go to your notes file.
44. Click right after **4. Tutor address:**, press the **space bar** once.
45. Paste.

### 6D. Connect the app to the tutor

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://github.com/mnqlee/el-camino-spanish/edit/main/firebase-config.js
```
3. Paste it into the address bar and press **Enter**.
4. Find the line that says `window.TUTOR_URL = "";`
5. Click exactly between the two quote marks `""` on that line.
6. Go to your notes file and copy the tutor address from line 4 (start at `https`, drag to the end).
7. Go back to GitHub.
8. Paste. The line now looks like `window.TUTOR_URL = "https://elcamino-tutor....workers.dev";`
9. Click **Commit changes…**.
10. Click **Commit changes** again.
11. Wait 1 minute.

### 6E. Check the tutor

1. Open the app address from line 2 of your notes and click reload.
2. Scroll down and tap **Revisión de Mamá**.
3. Scroll to the bottom and tap **Check connection**.
4. It should say **Connected · claude-sonnet-5-5**.
5. Tap **✕ Cerrar**.
6. Tap **CAMBIAR** (top right), tap a passport, then tap **Sesión para ti** (on Liam's screen: **Práctica con Robo**). In 10 to 20 seconds, a session made for that person appears.

**If Check connection says something else:**

| It says | Do this |
|---|---|
| TUTOR_URL is empty | Redo 6D. |
| Can't reach the Worker | Redo 6D and check the address. Then redo 6C steps 35 to 41 and check `ALLOWED_ORIGINS` is exactly `https://mnqlee.github.io` |
| The Worker has no ANTHROPIC_API_KEY secret | Redo 6C steps 25 to 32, then click Deploy. |

**Cost:** a session is about 3 to 4 cents, a full Conversa about 6 cents. All four of you every day comes to roughly $10 to $15 a month, inside the Max plan credits.

**Keep your notes file private.** Line 3 is your API key. You can delete line 3 now; Cloudflare already has it.

---

## Part 7. For Monse: reviewing the tutor (5 minutes a week)

1. Open El Camino on any device.
2. Scroll down and tap **Revisión de Mamá**. The number shows how many new lines are waiting.
3. Read the first card: the Spanish, the English, who saw it.
4. If it is natural and correct, tap **✓ Bien**.
5. If it is wrong, tap **✏️ Corregir**.
6. Type the correct Spanish in the box.
7. Tap **Guardar**.
8. Repeat for each card.

Her corrections go into every future tutor request, and the wrong version is never used again.

**Mamá's own voice (optional, 10 minutes, kids love it):**

9. On the home screen, scroll down and tap **Para papás**.
10. Press and hold the circle for 3 seconds, until it fills.
11. Tap **Grabar mi voz**.
12. Next to a phrase, tap **Grabar**, say it, tap **Parar**.
13. Tap **Escuchar** to check it, then **Guardar**.
14. Start with **Palabras de Liam**. From now on the kids hear your voice for those phrases on every device.

---

## Part 8. Real pronunciation grading and natural voices (25 minutes)

This turns on the part that listens to *how* each word is said, gives a score for every word and every Spanish sound (like the rolled rr), and replaces the robotic phone voice with a natural Mexican Spanish voice. It uses Microsoft Azure's free speech tier (Free F0): 5 hours of grading and 500,000 characters of voice a month.

Good to know before you start:
- Azure asks for a phone number and a card to prove you are a person. The Free F0 speech tier never charges the card.
- A new Azure account is a 30-day trial. Before day 30, Azure asks you to **upgrade to pay-as-you-go**. Do it (8E): the Free F0 speech service stays free after the upgrade. If you skip it, grading and voices switch off, and the app quietly goes back to the free browser check and the phone's voice until you upgrade.
- The free tier grades one recording at a time. If two kids press the mic in the same second, the second one waits a moment and tries again by itself.

Add two lines to your notes file first: **5. Azure key:** and **6. Azure region:**

### 8A. Make your Azure account

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://azure.microsoft.com/free
```
3. Paste it into the address bar and press **Enter**.
4. Click **Try Azure for free** (or **Start free**).
5. Sign in with a Microsoft account, or click **Create one** and follow the screens.
6. When it asks for your phone number, type it and enter the code it texts you.
7. When it asks for a card, type it in. (Free F0 is never charged.)
8. Accept the agreement and click **Sign up**.
9. Wait until the Azure home page (the **portal**) opens.

### 8B. Create the speech service

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://portal.azure.com/#create/Microsoft.CognitiveServicesSpeechServices
```
3. Paste it into the address bar and press **Enter**.
4. Under **Subscription**, make sure something is selected (for a new account it says **Azure subscription 1** or **Free Trial**).
5. Under **Resource group**, click **Create new**.
6. **Copy this**, paste it into the box, then click **OK**:
```
el-camino
```
7. Click the **Region** dropdown and choose **Japan East**.
8. Click the **Name** box. **Copy this** and paste it:
```
elcamino-speech-mnqlee
```
   If it says the name is taken, add a number at the end, like `elcamino-speech-mnqlee2`.
9. Click the **Pricing tier** dropdown and choose **Free F0**.
   (If **Free F0** isn't in the list, your account already has one free speech service. Use that one instead: skip to step 13 and open it from the portal's search bar by typing **Speech**.)
10. Click **Review + create** (bottom of the page).
11. Click **Create**.
12. Wait about 1 minute until it says **Your deployment is complete**, then click **Go to resource**.
13. In the left menu, click **Keys and Endpoint** (it may be under **Resource Management**).
14. Next to **KEY 1**, click the **copy** icon.
15. In your notes file, click after **5. Azure key:**, press the space bar, and paste.
16. On the same Azure page, find **Location/Region**. It says `japaneast`.
17. In your notes file, click after **6. Azure region:**, press the space bar, and type `japaneast`.

### 8C. Give the keys to your tutor

1. In Chrome, click the address bar.
2. **Copy this:**
```
https://dash.cloudflare.com/
```
3. Paste it into the address bar and press **Enter**.
4. Click **Workers & Pages**.
5. Click **elcamino-tutor**.
6. Click the **Settings** tab.
7. Under **Variables and Secrets**, click **+ Add**.
8. Set **Type** to **Secret**.
9. Click **Variable name**. **Copy this** and paste it:
```
AZURE_SPEECH_KEY
```
10. Click **Value** and paste your Azure key from line 5 of your notes.
11. Click **+ Add variable**. Leave **Type** as **Text**.
12. Click the new **Variable name** box. **Copy this** and paste it:
```
AZURE_SPEECH_REGION
```
13. Click its **Value** box. **Copy this** and paste it:
```
japaneast
```
14. Click **Deploy** (or **Save and deploy**).

### 8D. Put the newest tutor code in (2 minutes, always safe to do)

1. On the tutor's page in Cloudflare, click **Edit code**.
2. Open a new Chrome tab (Ctrl + T or Cmd + T).
3. **Copy this** into the new tab's address bar and press **Enter**:
```
https://github.com/mnqlee/el-camino-spanish/blob/main/worker/worker.js
```
4. Click the **copy** icon above the code ("Copy raw file").
5. Go back to the Cloudflare tab.
6. Click inside the code.
7. Press **Ctrl + A** (or **Cmd + A**), then **Delete**.
8. Paste.
9. Click **Deploy**.

### 8E. Before day 30: keep it free after the trial

1. In Chrome, open `https://portal.azure.com`.
2. If a banner says your free trial is ending, click **Upgrade**.
3. Choose **Pay-as-you-go** and confirm. Your speech service stays on **Free F0**, so it keeps costing nothing.

### 8F. Check it

1. Open the app and reload.
2. Scroll down and tap **Para papás**.
3. Press and hold the circle for 3 seconds.
4. Scroll down and tap **Check connections**.
5. It should say **Tutor connected · claude-sonnet-5-5 · Voices and grading connected**.
6. Tap **✕ Cerrar**.
7. Open a **Misión de hoy** and tap the microphone button. Say the phrase. You get a score, every word colored, and a tip for the weakest sound.
8. Optional: delete line 5 (the Azure key) from your notes file. Cloudflare already has it.

---

## Updating the app later

When you get a new version:

1. Unzip it (Part 1).
2. In Chrome, open `https://github.com/mnqlee/el-camino-spanish/upload/main`
3. Open the new folder and select **only these**: `app.js`, `app.css`, `storage.js`, `index.html`, `icon-180.png`, `sw.js`, `manifest.webmanifest`, and the folders `fonts`, `src`, `worker`, `docs`.
   **Do not include `firebase-config.js`.** Yours has your addresses in it.
4. Drag them onto the GitHub page.
5. Click **Commit changes**.
6. If the new version changed `worker.js`, do Part 8D (copy the new code into Cloudflare, Deploy). Your secrets stay; you only replace the code.

Nobody loses progress. Progress lives in Firebase, not in the app files.

---

## If something is off

| What you see | Do this |
|---|---|
| Yellow box: "Saving on this device only" | Redo Part 4. Check there is one quote mark on each side of the address. |
| Yellow box: "Offline…" | That device has no internet. Practice still saves and syncs when it's back online. |
| The mic says it couldn't start (iPhone) | Open Settings, tap General, tap Keyboard, turn on **Enable Dictation**. The "I said it" buttons always work too. |
| The mic says permission is blocked | Open the phone's Settings, find Safari (or Chrome), tap Microphone, choose Allow. Reload the app. |
| The app address shows "404" | Wait 2 more minutes after Part 3. Check that `index.html` is on the main page of your GitHub repository, not inside a folder. |
| Progress on one phone doesn't show on another | Make sure both are online. Close and reopen the app on the second phone. |
| Para papás says "Voices and grading not set up" | Redo Part 8C. Check `AZURE_SPEECH_REGION` is exactly `japaneast` and the key has no spaces. Then Part 8D. If it worked before, your Azure trial may have ended: do Part 8E. |
| No sounds | Tap the speaker button next to CAMBIAR. On iPhone, also check the silent switch on the side of the phone is off. |
| A shared iPad opens straight to one person | Tap CAMBIAR, untick **Solo yo uso este dispositivo**, tap the person. |
