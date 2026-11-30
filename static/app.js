const state = {
  mode: "standard",
  targetProvider: "auto",
  language: "Tamil",
  dialect: "Auto-Detect",
  outputLanguage: "English", // Permanently locked to English
  sessionId: null,
  languages: {},
  keys: JSON.parse(localStorage.getItem("levm_keys") || "{}"),
  currentAudio: null,
  isRecording: false,
  recognition: null,
  mediaRecorder: null,
  audioChunks: [],
  liveTranscript: "",
};

const FALLBACK_INDIAN_LANGUAGES = {
  Tamil: {
    code: "ta-IN",
    dialects: ["Auto-Detect", "Tanglish (Tamil + English)", "Madurai Tamil", "Kongu Tamil", "Chennai Slang", "Nellai Tamil", "Standard Tamil"],
  },
  Hindi: {
    code: "hi-IN",
    dialects: ["Auto-Detect", "Hinglish (Hindi + English)", "Mumbai Hindi / Bambaiya", "Bhojpuri-inflected", "Marwari-inflected", "Standard Hindi"],
  },
  Telugu: {
    code: "te-IN",
    dialects: ["Auto-Detect", "Tenglish (Telugu + English)", "Hyderabad / Telangana Slang", "Coastal Andhra", "Rayalaseema", "Standard Telugu"],
  },
  Kannada: {
    code: "kn-IN",
    dialects: ["Auto-Detect", "Kanglish (Kannada + English)", "Bengaluru Slang", "North Karnataka", "Coastal Kannada", "Standard Kannada"],
  },
  Malayalam: {
    code: "ml-IN",
    dialects: ["Auto-Detect", "Manglish (Malayalam + English)", "Kochi Slang", "Malabar", "Travancore", "Standard Malayalam"],
  },
  Marathi: {
    code: "mr-IN",
    dialects: ["Auto-Detect", "Marathi + English Mix", "Puneri Marathi", "Mumbai Tapori", "Varhadi", "Standard Marathi"],
  },
  Gujarati: {
    code: "gu-IN",
    dialects: ["Auto-Detect", "Gujarati + English Mix", "Kathiawadi", "Surti", "Ahmedabadi", "Standard Gujarati"],
  },
  Bengali: {
    code: "bn-IN",
    dialects: ["Auto-Detect", "Benglish (Bengali + English)", "Kolkata Colloquial", "Bangal", "Standard Bengali"],
  },
  "Rajasthani (Marwari)": {
    code: "hi-IN",
    dialects: ["Auto-Detect", "Marwari + English Mix", "Jaipuri / Dhundhari", "Mewari", "Standard Marwari"],
  },
  Odia: {
    code: "or-IN",
    dialects: ["Auto-Detect", "Odia + English Mix", "Bhubaneswar / Cuttack Slang", "Sambalpuri", "Standard Odia"],
  },
  Haryanvi: {
    code: "hi-IN",
    dialects: ["Auto-Detect", "Haryanvi + English Mix", "Rohtak / Sonipat Slang", "Bagar / Hisar", "Standard Haryanvi"],
  },
  Kashmiri: {
    code: "ks-IN",
    dialects: ["Auto-Detect", "Kashmiri + English Mix", "Srinagar / Koshur Slang", "Jammu Regional Mix", "Standard Kashmiri"],
  },
};

function showToast(msg) {
  const el = document.getElementById("toastBanner");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add("hidden"), 2600);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function initApp() {
  lucide.createIcons();
  try {
    const res = await fetch("/api/v1/levm/health");
    const data = await res.json();
    state.languages = data.languages || FALLBACK_INDIAN_LANGUAGES;

    const activeCount = Object.values(data.providers || {}).filter(Boolean).length;
    const statusEl = document.getElementById("providerStatus");
    statusEl.innerHTML = `<span class="w-2 h-2 rounded-full bg-[#0284C7]"></span><span>${activeCount} provider(s) active</span>`;
  } catch {
    state.languages = FALLBACK_INDIAN_LANGUAGES;
  }

  const langSel = document.getElementById("languageSelect");
  langSel.innerHTML = Object.keys(state.languages)
    .map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`)
    .join("");
  langSel.value = state.language;
  populateDialects(state.language);

  await refreshSessions();
  setupEvents();
  setupVoiceRecorder();
  setupCanvas();
}

function populateDialects(lang) {
  const dialects = (state.languages[lang] && state.languages[lang].dialects) || ["Auto-Detect"];
  const dSel = document.getElementById("dialectSelect");
  dSel.innerHTML = dialects.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join("");
  state.dialect = dialects[0];
}

async function refreshSessions() {
  try {
    const res = await fetch("/api/v1/levm/sessions");
    const data = await res.json();
    const list = document.getElementById("sessionList");
    if (!data.sessions || data.sessions.length === 0) {
      list.innerHTML = `<div class="text-[11px] text-[#6B85A3] px-1">No saved sessions yet.</div>`;
      return;
    }
    list.innerHTML = data.sessions
      .map(
        (s) => `
        <div class="group flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[#EAF2FC] cursor-pointer ${s.id === state.sessionId ? "bg-[#E3EFFD] border border-[#9CC2EE] text-[#0B2239] font-medium" : ""}">
          <span class="truncate flex-1" onclick="loadSession('${s.id}')">${escapeHtml(s.title)}</span>
          <button type="button" title="Delete session" onclick="removeSession(event, '${s.id}')" class="opacity-65 hover:opacity-100 text-[#4A6582] hover:text-rose-600 pl-1.5">
            &times;
          </button>
        </div>`
      )
      .join("");
  } catch {
    // ignore transient offline error
  }
}

window.removeSession = async function (event, sid) {
  event.stopPropagation();
  await fetch(`/api/v1/levm/sessions/${sid}`, { method: "DELETE" });
  if (state.sessionId === sid) {
    state.sessionId = null;
    resetStreamToHero();
  }
  await refreshSessions();
  showToast("Session deleted");
};

window.loadSession = async function (sid) {
  state.sessionId = sid;
  const res = await fetch(`/api/v1/levm/sessions/${sid}`);
  const data = await res.json();
  const stream = document.getElementById("workspaceStream");
  stream.innerHTML = "";
  (data.messages || []).forEach((m) => {
    if (m.role === "user") {
      appendUserBubble(m.native_text, m.emotion, m.dialect);
    } else {
      appendAssistantBubble(m.native_text, m.emotion || "neutral");
    }
  });
  await refreshSessions();
};

function resetStreamToHero() {
  const stream = document.getElementById("workspaceStream");
  stream.innerHTML = `
    <div id="emptyHero" class="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto space-y-3.5">
      <div class="w-12 h-12 rounded-2xl bg-[#EAF2FC] border border-[#B8D0EC] flex items-center justify-center text-[#0284C7] shadow-xs">
        <i data-lucide="audio-waveform" class="w-6 h-6"></i>
      </div>
      <h2 class="text-lg font-bold text-[#0B2239]">Speak or Write in Your Indian Language</h2>
      <p class="text-xs text-[#4A6582] leading-relaxed">
        Tap <strong class="text-[#0B2239]">Speak</strong> and talk naturally in Tamil, Hindi, Telugu, Kannada, Malayalam, Marathi, Rajasthani, Odia, Haryanvi, Kashmiri, or code-mixed slangs (Tanglish, Hinglish, Tenglish). LEVM delivers clear, empathetic <strong class="text-[#0284C7]">English</strong> text and neural voice.
      </p>
    </div>`;
  lucide.createIcons();
}

function appendUserBubble(text, emotion = "", dialect = "") {
  const hero = document.getElementById("emptyHero");
  if (hero) hero.remove();
  const stream = document.getElementById("workspaceStream");
  const badges = emotion
    ? `<div class="flex gap-1.5 mb-1.5 text-[10px]">
         <span class="px-2 py-0.5 rounded bg-[#E0F0FC] text-[#0284C7] font-semibold capitalize">${escapeHtml(emotion)}</span>
         <span class="px-2 py-0.5 rounded bg-white border border-[#C9DCF4] text-[#4A6582]">${escapeHtml(dialect)}</span>
       </div>`
    : "";
  stream.insertAdjacentHTML(
    "beforeend",
    `<div class="flex justify-end">
       <div class="max-w-xl bg-[#F7FAFF] border border-[#C9DCF4] rounded-2xl px-4 py-3 shadow-2xs">
         ${badges}
         <div class="text-sm text-[#0B2239] whitespace-pre-wrap">${escapeHtml(text)}</div>
       </div>
     </div>`
  );
  stream.scrollTop = stream.scrollHeight;
}

function appendAssistantBubble(text, emotion) {
  const stream = document.getElementById("workspaceStream");
  const id = "msg_" + Math.random().toString(36).slice(2, 9);
  stream.insertAdjacentHTML(
    "beforeend",
    `<div class="flex justify-start">
       <div class="max-w-2xl bg-white border border-[#B8D0EC] rounded-2xl px-4 py-3.5 space-y-2.5 shadow-xs">
         <div class="flex items-center justify-between text-[10px] text-[#4A6582]">
           <span class="font-mono uppercase tracking-wider font-semibold text-[#0F4C81]">LEVM Emotive English Output</span>
           <span class="px-1.5 py-0.5 rounded bg-[#EBF5FF] text-[#0284C7] font-medium border border-[#B8D0EC]">English (Locked)</span>
         </div>
         <div id="${id}" class="text-sm text-[#0B2239] leading-relaxed whitespace-pre-wrap">${escapeHtml(text)}</div>
         <div class="flex items-center gap-2 pt-1.5 border-t border-[#E6F1FC]">
           <button type="button" onclick="playEnglishVoice('${id}', '${escapeHtml(emotion)}')"
             class="px-3 py-1.5 rounded-lg bg-[#EBF5FF] hover:bg-[#DCEEFF] border border-[#9CC2EE] text-[#0F4C81] text-xs font-semibold flex items-center gap-1.5 transition">
             <i data-lucide="volume-2" class="w-3.5 h-3.5 text-[#0284C7]"></i> Listen (English Neural Voice)
           </button>
           <button type="button" onclick="copyTextById('${id}')"
             class="px-2.5 py-1.5 rounded-lg bg-[#F7FAFF] hover:bg-[#EAF2FC] border border-[#C9DCF4] text-[#4A6582] hover:text-[#0B2239] text-xs flex items-center gap-1 transition">
             <i data-lucide="copy" class="w-3.5 h-3.5"></i> Copy
           </button>
         </div>
       </div>
     </div>`
  );
  lucide.createIcons();
  stream.scrollTop = stream.scrollHeight;
}

window.copyTextById = async function (elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  await navigator.clipboard.writeText(el.innerText);
  showToast("Copied response to clipboard");
};

function appendCompareView(data) {
  const hero = document.getElementById("emptyHero");
  if (hero) hero.remove();
  const stream = document.getElementById("workspaceStream");
  const levm = data.levm_result;
  const leftId = "cmp_l_" + Math.random().toString(36).slice(2, 8);
  const rightId = "cmp_r_" + Math.random().toString(36).slice(2, 8);

  stream.insertAdjacentHTML(
    "beforeend",
    `<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
       <div class="p-4 rounded-2xl bg-[#F7FAFF] border border-[#C9DCF4] space-y-3 flex flex-col justify-between">
         <div class="space-y-2">
           <div class="flex items-center justify-between">
             <span class="text-xs font-semibold text-[#4A6582]">Direct Native LLM (No Bridge)</span>
             <span class="text-[10px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">Depth ${data.direct_prompt_depth}/100</span>
           </div>
           <div id="${leftId}" class="text-xs text-[#0B2239] whitespace-pre-wrap leading-relaxed">${escapeHtml(data.direct_native_reply)}</div>
         </div>
         <div class="pt-2 border-t border-[#DCE9F8] flex items-center justify-between text-[11px] text-[#4A6582]">
           <span>Latency: ${data.direct_latency_ms} ms</span>
           <button type="button" onclick="playEnglishVoice('${leftId}', 'neutral')" class="text-[#0F4C81] hover:underline font-medium">Play Audio</button>
         </div>
       </div>

       <div class="p-4 rounded-2xl bg-white border-2 border-[#0284C7] space-y-3 flex flex-col justify-between shadow-sm">
         <div class="space-y-2">
           <div class="flex items-center justify-between">
             <span class="text-xs font-bold text-[#0284C7]">LEVM 4-Layer Bridge (English Out)</span>
             <span class="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#EBF5FF] text-[#0F4C81] border border-[#B8D0EC]">Depth ${levm.bridge.prompt_depth_score}/100 · Fit ${data.cultural_fit_score}%</span>
           </div>
           <div id="${rightId}" class="text-xs text-[#0B2239] whitespace-pre-wrap leading-relaxed">${escapeHtml(levm.final_native_response)}</div>
         </div>
         <div class="pt-2 border-t border-[#E6F1FC] flex items-center justify-between text-[11px] text-[#4A6582]">
           <span>Total: ${levm.telemetry.total_ms} ms · Emotion Match ${data.emotion_alignment_score}%</span>
           <button type="button" onclick="playEnglishVoice('${rightId}', '${escapeHtml(levm.emotion_profile.primary_emotion)}')" class="text-[#0284C7] hover:underline font-semibold">Play English Voice</button>
         </div>
       </div>
     </div>`
  );
  stream.scrollTop = stream.scrollHeight;
}

window.playEnglishVoice = async function (elementId, emotion) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const text = el.innerText;
  if (state.currentAudio) {
    state.currentAudio.pause();
    state.currentAudio = null;
  }
  showToast("Playing English neural voice...");
  try {
    const res = await fetch("/api/v1/levm/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, language: "English", primary_emotion: emotion }),
    });
    if (!res.ok) throw new Error("TTS fallback");
    const data = await res.json();
    const audio = new Audio(`data:${data.mime_type};base64,${data.audio_base64}`);
    state.currentAudio = audio;
    await audio.play();
  } catch {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "en-IN";
      window.speechSynthesis.speak(utter);
    }
  }
};

function updateXray(res) {
  const ep = res.emotion_profile;
  const br = res.bridge;
  const rt = res.router;
  const tm = res.telemetry;

  document.getElementById("xrayLangBadge").textContent = `${ep.detected_language} → English`;
  document.getElementById("xrayEmotion").textContent = `${ep.primary_emotion} (${ep.detected_dialect})`;
  document.getElementById("xrayIntensityText").textContent = `${ep.intensity}%`;
  document.getElementById("xrayIntensityBar").style.width = `${ep.intensity}%`;
  document.getElementById("xrayTags").innerHTML = (ep.tone_tags || [])
    .map((t) => `<span class="px-2 py-0.5 rounded bg-[#F0F7FF] border border-[#C9DCF4]">${escapeHtml(t)}</span>`)
    .join("");

  document.getElementById("xrayDepth").textContent = `Depth ${br.prompt_depth_score}/100`;
  document.getElementById("xraySyntax").textContent = `Syntax: ${br.syntax_format_used}${br.rag_context_used ? " · RAG" : ""}`;
  document.getElementById("xrayEnglishPrompt").textContent = br.enhanced_english_prompt;

  document.getElementById("xrayCostTier").textContent = rt.cost_tier;
  document.getElementById("xrayTargetModel").textContent = rt.target_provider.toUpperCase();
  document.getElementById("xrayActualModel").textContent = rt.actual_model_used;
  const fbEl = document.getElementById("xrayFallbackNote");
  if (rt.fallback_triggered && rt.fallback_reason) {
    fbEl.textContent = `Failover: ${rt.fallback_reason}`;
    fbEl.classList.remove("hidden");
  } else {
    fbEl.classList.add("hidden");
  }
  document.getElementById("xrayPeakEnglish").textContent = rt.english_reasoning_output;

  document.getElementById("xrayTotalMs").textContent = `${tm.total_ms} ms`;
  document.getElementById("xrayVoiceMeta").textContent = `${tm.voice_name} (${tm.voice_rate}, ${tm.voice_pitch})`;
  const steps = [
    ["L1 EAP", tm.l1_eap_ms],
    ["L2 Bridge", tm.l2_bridge_ms],
    ["L3 Router", tm.l3_router_ms],
    ["L4 NES (English)", tm.l4_nes_ms],
  ];
  const maxStep = Math.max(...steps.map((s) => s[1]), 1);
  document.getElementById("xrayLatencyBars").innerHTML = steps
    .map(
      ([label, ms]) => `
      <div>
        <div class="flex justify-between"><span>${label}</span><span class="font-mono text-[#0B2239]">${ms} ms</span></div>
        <div class="w-full h-1.5 bg-[#E6F1FC] rounded overflow-hidden mt-0.5">
          <div class="h-full bg-[#0284C7]" style="width:${Math.round((ms / maxStep) * 100)}%"></div>
        </div>
      </div>`
    )
    .join("");
}

async function sendMessage() {
  if (state.isRecording) {
    stopVoiceRecording();
  }
  const input = document.getElementById("chatInput");
  const text = input.value.trim();
  if (!text) return;
  input.value = "";

  const payload = {
    user_text: text,
    language: state.language,
    dialect: state.dialect,
    output_language: "English",
    target_provider: state.targetProvider,
    session_id: state.sessionId,
    key_overrides: state.keys,
  };

  appendUserBubble(text);
  const sendBtn = document.getElementById("sendBtn");
  sendBtn.disabled = true;
  sendBtn.classList.add("opacity-50");

  try {
    if (state.mode === "compare") {
      const res = await fetch("/api/v1/levm/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Request failed");
      state.sessionId = data.levm_result.session_id;
      updateXray(data.levm_result);
      appendCompareView(data);
    } else {
      const res = await fetch("/api/v1/levm/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Request failed");
      state.sessionId = data.session_id;
      updateXray(data);
      appendAssistantBubble(
        data.final_native_response,
        data.emotion_profile.primary_emotion
      );
    }
    await refreshSessions();
  } catch (err) {
    appendAssistantBubble(`Error: ${err.message}`, "neutral");
  } finally {
    sendBtn.disabled = false;
    sendBtn.classList.remove("opacity-50");
  }
}

function setupVoiceRecorder() {
  const micBtn = document.getElementById("micBtn");
  const stopInlineBtn = document.getElementById("stopMicInlineBtn");

  const toggleMic = () => {
    if (state.isRecording) {
      stopVoiceRecording();
    } else {
      startVoiceRecording();
    }
  };

  micBtn.addEventListener("click", toggleMic);
  stopInlineBtn.addEventListener("click", stopVoiceRecording);
}

async function startVoiceRecording() {
  state.isRecording = true;
  state.liveTranscript = "";
  state.audioChunks = [];

  const micBtn = document.getElementById("micBtn");
  const micWave = document.getElementById("micWave");
  const micLabel = document.getElementById("micLabel");
  const banner = document.getElementById("recordingBanner");
  const statusText = document.getElementById("recordingStatusText");

  micBtn.classList.add("mic-recording");
  micWave.classList.remove("hidden");
  micLabel.textContent = "Stop";
  banner.classList.remove("hidden");
  statusText.textContent = `Listening & recording in ${state.language}... Tap Stop when done.`;

  const langCode = (state.languages[state.language] && state.languages[state.language].code) || "ta-IN";

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRecognition) {
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = langCode;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        let finalStr = "";
        for (let i = 0; i < event.results.length; i++) {
          finalStr += event.results[i][0].transcript + " ";
        }
        state.liveTranscript = finalStr.trim();
        if (state.liveTranscript) {
          document.getElementById("chatInput").value = state.liveTranscript;
        }
      };
      recognition.onerror = () => {};
      recognition.start();
      state.recognition = recognition;
    } catch {
      state.recognition = null;
    }
  }

  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) state.audioChunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (!state.liveTranscript && state.audioChunks.length > 0) {
          const blob = new Blob(state.audioChunks, { type: "audio/webm" });
          const form = new FormData();
          form.append("file", blob, "recording.webm");
          form.append("language", state.language);
          form.append("key_overrides", JSON.stringify(state.keys));
          showToast("Transcribing recorded voice...");
          try {
            const resp = await fetch("/api/v1/levm/voice", { method: "POST", body: form });
            const data = await resp.json();
            if (resp.ok && data.text) {
              document.getElementById("chatInput").value = data.text;
              showToast("Voice transcribed");
            }
          } catch {
            // ignore if offline
          }
        }
      };
      recorder.start();
      state.mediaRecorder = recorder;
    } catch {
      if (!SpeechRecognition) {
        showToast("Microphone permission denied or unavailable.");
        stopVoiceRecording();
      }
    }
  }
}

function stopVoiceRecording() {
  state.isRecording = false;
  document.getElementById("micBtn").classList.remove("mic-recording");
  document.getElementById("micWave").classList.add("hidden");
  document.getElementById("micLabel").textContent = "Speak";
  document.getElementById("recordingBanner").classList.add("hidden");

  if (state.recognition) {
    try {
      state.recognition.stop();
    } catch {}
    state.recognition = null;
  }
  if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
    try {
      state.mediaRecorder.stop();
    } catch {}
  }
}

function setupEvents() {
  document.getElementById("sendBtn").addEventListener("click", sendMessage);
  document.getElementById("chatInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  document.getElementById("newChatBtn").addEventListener("click", () => {
    state.sessionId = null;
    resetStreamToHero();
    refreshSessions();
    showToast("Started new voice session");
  });

  document.getElementById("languageSelect").addEventListener("change", (e) => {
    state.language = e.target.value;
    populateDialects(state.language);
    showToast(`Input language set to ${state.language} (Output locked to English)`);
  });

  document.getElementById("dialectSelect").addEventListener("change", (e) => {
    state.dialect = e.target.value;
  });

  document.querySelectorAll(".provider-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".provider-btn").forEach((b) => {
        b.className = "provider-btn py-1.5 px-2 rounded-lg text-xs bg-white border border-[#C9DCF4] text-[#0B2239] hover:bg-[#EAF2FC] transition" + (b.dataset.provider === "auto" ? " col-span-2" : "");
      });
      btn.className = "provider-btn py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-[#0284C7] border border-[#0284C7] text-white shadow-xs transition" + (btn.dataset.provider === "auto" ? " col-span-2" : "");
      state.targetProvider = btn.dataset.provider;
      showToast(`Model route: ${btn.textContent.trim()}`);
    });
  });

  document.getElementById("modeStandardBtn").addEventListener("click", () => {
    state.mode = "standard";
    document.getElementById("modeStandardBtn").className = "px-3 py-1 rounded-lg text-xs font-semibold bg-[#0284C7] text-white transition";
    document.getElementById("modeCompareBtn").className = "px-3 py-1 rounded-lg text-xs font-medium text-[#4A6582] hover:text-[#0B2239] transition";
    showToast("Standard Chat mode active");
  });

  document.getElementById("modeCompareBtn").addEventListener("click", () => {
    state.mode = "compare";
    document.getElementById("modeCompareBtn").className = "px-3 py-1 rounded-lg text-xs font-semibold bg-[#0284C7] text-white transition";
    document.getElementById("modeStandardBtn").className = "px-3 py-1 rounded-lg text-xs font-medium text-[#4A6582] hover:text-[#0B2239] transition";
    showToast("Side-by-Side Judge Mode active");
  });

  document.getElementById("toggleXrayBtn").addEventListener("click", () => {
    document.getElementById("xrayPanel").classList.toggle("hidden");
  });

  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.language = btn.dataset.lang;
      document.getElementById("languageSelect").value = state.language;
      populateDialects(state.language);
      if (btn.dataset.dialect) {
        state.dialect = btn.dataset.dialect;
        document.getElementById("dialectSelect").value = state.dialect;
      }
      document.getElementById("chatInput").value = btn.dataset.text;
      sendMessage();
    });
  });

  document.getElementById("openKeysBtn").addEventListener("click", () => {
    document.getElementById("keyGroq").value = state.keys.groq || "";
    document.getElementById("keyGemini").value = state.keys.gemini || "";
    document.getElementById("keyOpenai").value = state.keys.openai || "";
    document.getElementById("keyAnthropic").value = state.keys.anthropic || "";
    document.getElementById("keysModal").classList.remove("hidden");
  });
  document.getElementById("closeKeysModal").addEventListener("click", () => document.getElementById("keysModal").classList.add("hidden"));
  document.getElementById("saveKeysBtn").addEventListener("click", () => {
    state.keys = {
      groq: document.getElementById("keyGroq").value.trim(),
      gemini: document.getElementById("keyGemini").value.trim(),
      openai: document.getElementById("keyOpenai").value.trim(),
      anthropic: document.getElementById("keyAnthropic").value.trim(),
    };
    localStorage.setItem("levm_keys", JSON.stringify(state.keys));
    document.getElementById("keysModal").classList.add("hidden");
    showToast("API keys saved locally");
  });

  document.getElementById("openApiModalBtn").addEventListener("click", () => document.getElementById("apiModal").classList.remove("hidden"));
  document.getElementById("closeApiModal").addEventListener("click", () => document.getElementById("apiModal").classList.add("hidden"));
  document.getElementById("copyCurlBtn").addEventListener("click", async () => {
    const snippet = document.getElementById("curlSnippet").innerText;
    await navigator.clipboard.writeText(snippet);
    showToast("cURL snippet copied");
  });

  document.getElementById("ocrBtn").addEventListener("click", () => document.getElementById("ocrModal").classList.remove("hidden"));
  document.getElementById("closeOcrModal").addEventListener("click", () => document.getElementById("ocrModal").classList.add("hidden"));
}

function setupCanvas() {
  const canvas = document.getElementById("drawCanvas");
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#F7FAFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#0B2239";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  let drawing = false;

  const getPos = (e) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  canvas.addEventListener("pointerdown", (e) => {
    drawing = true;
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  });
  window.addEventListener("pointerup", () => (drawing = false));

  document.getElementById("clearCanvasBtn").addEventListener("click", () => {
    ctx.fillStyle = "#F7FAFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  });

  async function runOcr(dataUrl) {
    const extractBtn = document.getElementById("runCanvasOcrBtn");
    extractBtn.disabled = true;
    extractBtn.textContent = "Extracting...";
    try {
      const res = await fetch("/api/v1/levm/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image_base64: dataUrl,
          language: state.language,
          key_overrides: state.keys,
        }),
      });
      const data = await res.json();
      if (res.ok && data.text) {
        document.getElementById("chatInput").value = data.text;
        document.getElementById("ocrModal").classList.add("hidden");
        showToast("Handwriting extracted to input box");
      } else {
        showToast(data.detail || "OCR failed");
      }
    } finally {
      extractBtn.disabled = false;
      extractBtn.textContent = "Extract Text";
    }
  }

  document.getElementById("runCanvasOcrBtn").addEventListener("click", () => runOcr(canvas.toDataURL("image/png")));
  document.getElementById("ocrFileInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => runOcr(reader.result);
    reader.readAsDataURL(file);
  });
}

initApp();
