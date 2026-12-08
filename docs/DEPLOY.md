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
14. Press **select all** (Ctrl + A or Cmd + A). Everything in the folder is highlighted, including the folders named src, build, docs, tests and worker.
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
4. Look at the bottom of the screen. There should be **no orange box** that says "Saving on this device only".
   (If you see it, redo Part 4 and check the quote marks.)
5. Tap the **🪖 Papá** picture at the top.
6. Tap the **🎙 Misión del día** card.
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
20. Tap that person's picture: 🩰 Milani, 🎭 Madison, 🦖 Liam or 🪖 Papá. The device remembers it.
21. Tap **📝 Prueba de nivel** and take the placement test. Sit with Liam for his.
22. The first time someone taps a **🎤** button, the phone asks to use the microphone. Tap **Allow**.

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
2. Scroll down and tap **👩‍🏫 Revisión de Mamá**.
3. Scroll to the bottom and tap **Check connection**.
4. It should say **Connected · claude-sonnet-5-5**.
5. Tap **✕ Cerrar**.
6. Tap a person's picture, then tap **🎯 Sesión para ti**. In 10 to 20 seconds, a session made for them appears.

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
2. Scroll down and tap **👩‍🏫 Revisión de Mamá**. The number shows how many new lines are waiting.
3. Read the first card: the Spanish, the English, who saw it.
4. If it is natural and correct, tap **✓ Bien**.
5. If it is wrong, tap **✏️ Corregir**.
6. Type the correct Spanish in the box.
7. Tap **Guardar**.
8. Repeat for each card.

Her corrections go into every future tutor request, and the wrong version is never used again.

---

## Updating the app later

When you get a new version:

1. Unzip it (Part 1).
2. In Chrome, open `https://github.com/mnqlee/el-camino-spanish/upload/main`
3. Open the new folder and select **only these**: `app.js`, `app.css`, `storage.js`, `index.html`, and the folders `src`, `worker`, `docs`, `tests`.
   **Do not include `firebase-config.js`.** Yours has your addresses in it.
4. Drag them onto the GitHub page.
5. Click **Commit changes**.
6. If the new version changed `worker.js`, redo Part 6C steps 12 to 22 (copy the new code into Cloudflare, Deploy).

Nobody loses progress. Progress lives in Firebase, not in the app files.

---

## If something is off

| What you see | Do this |
|---|---|
| Orange box: "Saving on this device only" | Redo Part 4. Check there is one quote mark on each side of the address. |
| Orange box: "Offline…" | That device has no internet. Practice still saves and syncs when it's back online. |
| 🎤 says the mic couldn't start (iPhone) | Open Settings, tap General, tap Keyboard, turn on **Enable Dictation**. The "I said it" buttons always work too. |
| 🎤 says permission is blocked | Open the phone's Settings, find Safari (or Chrome), tap Microphone, choose Allow. Reload the app. |
| The app address shows "404" | Wait 2 more minutes after Part 3. Check that `index.html` is on the main page of your GitHub repository, not inside a folder. |
| Progress on one phone doesn't show on another | Make sure both are online. Close and reopen the app on the second phone. |
