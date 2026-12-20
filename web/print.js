"use strict";

const dialog = document.querySelector("#options");
const form = dialog.querySelector("form");
const panel = form.querySelector("#pin");
const keypad = form.querySelector("#keypad");
const submit = form.querySelector('[type="submit"]');
let pin = "";
const message = form.querySelector('[role="alert"]');
const phone = document.querySelector('.contact a[href^="tel:"]');
let generation = 0;

const profiles = Array.from(document.querySelectorAll('.contact a[href^="https:"]'),
  link => ({ link, label: link.textContent }));

window.addEventListener("beforeprint", () => {
  for (const { link } of profiles) link.textContent = link.href;
});
window.addEventListener("afterprint", () => {
  for (const { link, label } of profiles) link.textContent = label;
});

async function decryptPhone(secret) {
  // The payload contains a 16-byte salt, 12-byte IV and authenticated ciphertext.
  const data = Uint8Array.from(atob("5R2HSVPWcutmLLznqcEnFTIgFS/qSJVLnl+eOeae72otzcexd8mOWrTzNDGoTOGYuYWEvPyue7IVtf7T"), ch => ch.charCodeAt(0));
  const material = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"]
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: data.slice(0, 16), iterations: 600000, hash: "SHA-256" },
    material, { name: "AES-GCM", length: 256 }, false, ["decrypt"]
  );
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: data.slice(16, 28) }, key, data.slice(28)
  );
  return new TextDecoder().decode(bytes);
}

function updatePin(value) {
  pin = value;
  form.querySelector("output").textContent = "●".repeat(pin.length) + "○".repeat(8 - pin.length);
  submit.disabled = !panel.hidden && pin.length !== 8;
  message.textContent = "";
}

function shuffleKeys() {
  const digits = Array.from("0123456789");
  keypad.replaceChildren();
  while (digits.length) {
    const index = crypto.getRandomValues(new Uint32Array(1))[0] % digits.length;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = digits.splice(index, 1)[0];
    keypad.append(button);
  }
  for (const label of ["Clear", "Delete"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    keypad.insertBefore(button, label === "Clear" ? keypad.lastChild : null);
  }
}

keypad.onclick = event => {
  if (event.target.tagName !== "BUTTON") return;
  const key = event.target.textContent;
  if (key === "Clear") updatePin("");
  else if (key === "Delete") updatePin(pin.slice(0, -1));
  else if (pin.length < 8) updatePin(pin + key);
};

function selectCountry() {
  generation++;
  const korean = form.elements.country.value === "KR";
  panel.hidden = !korean;
  updatePin("");
  if (korean) shuffleKeys();
}

function choosePhone() {
  if (dialog.open) return;
  form.reset();
  selectCountry();
  dialog.showModal();
}

document.querySelector(".print-button").onclick = choosePhone;
document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "p") {
    event.preventDefault();
    choosePhone();
  }
});
form.onchange = event => {
  if (event.target.name === "country") selectCountry();
};
form.querySelector('form > button[type="button"]').onclick = () => dialog.close();
dialog.onclose = () => {
  generation++;
  updatePin("");
};

form.onsubmit = async event => {
  event.preventDefault();
  const current = ++generation;
  if (form.elements.country.value === "KR") {
    if (!crypto.subtle) {
      message.textContent = "Use HTTPS or localhost to unlock the KR number.";
      return;
    }
    if (pin.length !== 8) return;
    const pending = decryptPhone(pin);
    updatePin("");
    let number;
    try {
      number = await pending;
    } catch {
      if (dialog.open && current === generation) {
        message.textContent = "Unable to unlock the KR number. Check the PIN.";
        shuffleKeys();
      }
      return;
    }
    if (!dialog.open || current !== generation) return;
    const privateLink = document.createElement("a");
    privateLink.className = "print-only";
    privateLink.href = "tel:" + number.replaceAll(" ", "");
    privateLink.textContent = number;
    phone.classList.add("no-print");
    phone.after(privateLink);
    window.addEventListener("afterprint", () => {
      privateLink.remove();
      phone.classList.remove("no-print");
    }, { once: true });
  }
  dialog.close();
  window.print();
};
