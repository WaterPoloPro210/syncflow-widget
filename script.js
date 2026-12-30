const launcher = document.getElementById("sf-launcher");
const widget = document.getElementById("sf-widget");
const closeBtn = document.getElementById("sf-close");
const urgencyBtns = document.querySelectorAll(".sf-urgency-btn");
const urgencyInput = document.getElementById("sf-urgency");
const form = document.getElementById("sf-form");
const submitBtn = form.querySelector(".sf-submit");
const successBox = document.getElementById("sf-success");
const emailPreview = document.getElementById("sf-email-preview");
const resetBtn = document.getElementById("sf-reset");

// 1. Open / Close widget
launcher.addEventListener("click", () => widget.classList.toggle("open"));
closeBtn.addEventListener("click", () => widget.classList.remove("open"));

// 2. Urgency selector
urgencyBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    urgencyBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    urgencyInput.value = btn.dataset.val;
  });
});

// 3. Submit handler (Sends REAL email alert via Web3Forms)
form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = document.getElementById("sf-name").value.trim();
  const phone = document.getElementById("sf-phone").value.trim();
  const service = document.getElementById("sf-service").value.trim();
  const urgency = urgencyInput.value;
  const pageUrl = window.location.pathname || "/";
  const time = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  submitBtn.disabled = true;
  submitBtn.textContent = "Sending to Dispatcher...";

  const payload = {
    access_key: "f3f08fd3-38cd-4c4e-9e75-55bea5228b5e",
    subject: `🚨 New Lead: ${service.slice(0, 28)} — ${name}`,
    from_name: "SyncFlow Dispatch Alert",
    Urgency: urgency,
    Name: name,
    Phone: phone,
    Service: service,
    Page: pageUrl,
    Time: time
  };

  try {
    const response = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (result.success) {
      emailPreview.textContent =
        `✅ REAL EMAIL SENT!\n` +
        `Subject: 🚨 New Lead: ${service.slice(0, 28)} — ${name}\n\n` +
        `Urgency: ${urgency}\n` +
        `Name: ${name}\n` +
        `Phone: ${phone}\n` +
        `Time: ${time}`;
      form.style.display = "none";
      successBox.style.display = "flex";
    } else {
      alert("Error sending lead. Double-check your Access Key in script.js.");
      submitBtn.disabled = false;
      submitBtn.textContent = "Notify Dispatcher Now";
    }
  } catch (err) {
    alert("Network error—make sure you're connected to Wi-Fi and try again.");
    submitBtn.disabled = false;
    submitBtn.textContent = "Notify Dispatcher Now";
  }
});

// 4. Reset back to form for another demo run
resetBtn.addEventListener("click", () => {
  form.reset();
  urgencyBtns.forEach((b, i) => b.classList.toggle("active", i === 0));
  urgencyInput.value = "Today / Urgent";
  submitBtn.disabled = false;
  submitBtn.textContent = "Notify Dispatcher Now";
  successBox.style.display = "none";
  form.style.display = "block";
});
