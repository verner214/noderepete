// prat.js - Taligenkänning för webbsidor. funkade inte. meningen var att man skulle kunna säga "backa" och då gå tillbaka i historiken. eller säga "stäng av" och då stänga av taligenkänningen. man skulle också kunna definiera egna kommandon i window.prat365. men det funkade inte. kanske för att webbläsaren inte stödjer taligenkänning.
(function () {
    "use strict";

    var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    var storageKey = "prat365.active";
    var recognition = null;
    var active = false;
    var button = null;
    var frame = null;

    function normalize(text) {
        return (text || "")
            .toLowerCase()
            .replace(/[.,!?;:'"\-]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function readStoredState() {
        try {
            if (window.localStorage && window.localStorage.getItem(storageKey) === "true") {
                return true;
            }
        } catch (error) {
            // localStorage may be blocked; try the cookie fallback.
        }

        var cookie = document.cookie.split(";");
        for (var i = 0; i < cookie.length; i++) {
            var pair = cookie[i].trim().split("=");
            if (pair[0] === storageKey && pair[1] === "true") {
                return true;
            }
        }
        return false;
    }

    function saveState(value) {
        try {
            if (window.localStorage) {
                window.localStorage.setItem(storageKey, value ? "true" : "false");
            }
        } catch (error) {
            // Continue with the cookie fallback.
        }

        document.cookie = storageKey + "=" + (value ? "true" : "false") +
            "; path=/; max-age=" + (value ? 31536000 : 0) + "; samesite=lax";
    }

    function showButtonTemporarily() {
        if (!button || active) {
            return;
        }

        button.style.display = "block";
        window.clearTimeout(showButtonTemporarily.timer);
        showButtonTemporarily.timer = window.setTimeout(function () {
            if (!active) {
                button.style.display = "none";
            }
        }, 5000);
    }

    function createButton() {
        button = document.createElement("button");
        button.type = "button";
        button.textContent = "Aktivera röststyrning";
        button.setAttribute("aria-label", "Aktivera röststyrning");
        button.style.cssText =
            "position:fixed;right:16px;bottom:16px;z-index:2147483647;" +
            "padding:12px 16px;border:0;border-radius:8px;" +
            "background:#1976d2;color:white;font-size:16px;cursor:pointer;" +
            "box-shadow:0 2px 10px rgba(0,0,0,.35);";
        button.addEventListener("click", activate);
        document.body.appendChild(button);
    }

    function createFrame() {
        frame = document.createElement("div");
        frame.setAttribute("aria-hidden", "true");
        frame.style.cssText =
            "position:fixed;inset:0;z-index:2147483646;pointer-events:none;" +
            "border:8px solid rgba(255,0,0,.45);box-sizing:border-box;";
        document.body.appendChild(frame);
    }

    function removeFrame() {
        if (frame) {
            frame.remove();
            frame = null;
        }
    }

    function resolveCommand(command) {
        if (typeof command === "function") {
            return command;
        }
        if (typeof command !== "string") {
            return null;
        }

        var path = command.split(".");
        var value = window;
        for (var i = 0; i < path.length; i++) {
            if (value[path[i]] === undefined) {
                return null;
            }
            value = value[path[i]];
        }
        return typeof value === "function" ? value : null;
    }

    function getCustomCommands() {
        var custom = window.prat365;
        if (!Array.isArray(custom) && custom && typeof custom === "object") {
            var mapped = [];
            Object.keys(custom).forEach(function (word) {
                mapped.push([word, custom[word]]);
            });
            return mapped;
        }
        if (!Array.isArray(custom)) {
            return [];
        }

        return custom.map(function (item) {
            if (Array.isArray(item)) {
                return [item[0], item[1]];
            }
            if (item && typeof item === "object") {
                var word = item.ord || item.word || item.phrase;
                var command = item.kommando || item.command || item.action;
                return [word, command];
            }
            return [null, null];
        });
    }

    function execute(text) {
        console.log("Taligenkänning:", text);
        text = normalize(text);
        console.log("normaliserad:", text);

        if (text.indexOf("backa") !== -1) {
            history.back();
            return;
        }

        if (text.indexOf("stäng av") !== -1 || text.indexOf("stang av") !== -1) {
            deactivate();
            return;
        }

        var custom = getCustomCommands();
        for (var i = 0; i < custom.length; i++) {
            var word = normalize(custom[i][0]);
            if (word && text.indexOf(word) !== -1) {
                var command = resolveCommand(custom[i][1]);
                if (command) {
                    command();
                }
                return;
            }
        }
    }

    function activate() {
        if (!SpeechRecognition) {
            alert("Webbläsaren saknar stöd för taligenkänning.");
            return;
        }

        if (!recognition) {
            recognition = new SpeechRecognition();
            recognition.lang = "sv-SE";
            recognition.continuous = true;
            recognition.interimResults = false;

            recognition.onresult = function (event) {
                console.log("onresult");
                for (var i = event.resultIndex; i < event.results.length; i++) {
                    if (event.results[i].isFinal) {
                        execute(event.results[i][0].transcript);
                    }
                }
            };

            recognition.onerror = function (event) {
                console.log("Taligenkänningsfel:", event.error);
            };

            recognition.onend = function () {
                console.log("onend:" + active);
                if (active) {
                    try {
                        recognition.start();
                    } catch (error) {
                        console.log("error starta" + error);
                        window.setTimeout(function () {
                            if (active) {
                                try { recognition.start(); } catch (ignored) {}
                            }
                        }, 250);
                    }
                }
            };
        }

        active = true;
        saveState(true);
        if (button) {
            button.style.display = "none";
        }
        removeFrame();
        createFrame();

        try {
            recognition.start();
        } catch (error) {
            console.log("Kunde inte starta taligenkänning:", error);
        }
    }

    function deactivate() {
        active = false;
        saveState(false);
        removeFrame();

        if (recognition) {
            try { recognition.stop(); } catch (error) {}
        }

        showButtonTemporarily();
    }

    function init() {
        createButton();
        button.style.display = "none";

        if (!SpeechRecognition) {
            button.textContent = "Röststyrning stöds inte";
        }

        if (readStoredState()) {
            activate();
        } else {
            showButtonTemporarily();
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
