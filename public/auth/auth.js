const loginSection = document.getElementById("login-section");
const registerSection = document.getElementById("register-section");
const accountSection = document.getElementById("account-section");
const message = document.getElementById("message");

function showSection(section) {
    loginSection.hidden = true;
    registerSection.hidden = true;
    accountSection.hidden = true;

    section.hidden = false;
    message.hidden = true;
}

function showMessage(text, success = false) {
    message.textContent = text;
    message.className = success
        ? "alert alert-success"
        : "alert alert-danger";

    message.hidden = false;
}

async function request(endpoint, method = "GET", data = null) {
    const options = {
        method: method,
        credentials: "same-origin"
    };

    if (data !== null) {
        options.headers = {
            "Content-Type": "application/json"
        };

        options.body = JSON.stringify(data);
    }

    const response = await fetch("/api/auth/" + endpoint, options);

    // Auth module unavailable: show "Unable to connect" instead of a wrong-password message
    if (response.status === 503) {
        throw new Error("Auth service unavailable");
    }

    const result = await response.json();

    return {
        ok: response.ok,
        data: result
    };
}

function showAccount(user) {
    showSection(accountSection);

    document.getElementById("account-name").textContent =
        "Welcome, " + user.username;

    document.getElementById("account-role").textContent =
        user.is_admin === 1 ? "Administrator" : "Customer";
}

// Switch between login and register
document.getElementById("show-register")
    .addEventListener("click", function () {
        showSection(registerSection);
    });

document.getElementById("show-login")
    .addEventListener("click", function () {
        showSection(loginSection);
    });

// Login
document.getElementById("login-form")
    .addEventListener("submit", async function (event) {
        event.preventDefault();

        const username =
            document.getElementById("login-username").value.trim();

        const password =
            document.getElementById("login-password").value;

        try {
            const result = await request("login", "POST", {
                username: username,
                password: password
            });

            if (result.ok) {
                event.target.reset();
                showAccount(result.data);
            } else {
                showMessage("Invalid username or password.");
            }
        } catch (error) {
            showMessage("Unable to connect to the server.");
        }
    });

// Register
document.getElementById("register-form")
    .addEventListener("submit", async function (event) {
        event.preventDefault();

        const username =
            document.getElementById("register-username").value.trim();

        const password =
            document.getElementById("register-password").value;

        try {
            const result = await request("register", "POST", {
                username: username,
                password: password
            });

            if (result.ok) {
                event.target.reset();
                showSection(loginSection);

                document.getElementById("login-username").value =
                    username;

                showMessage(
                    "Account created successfully. Please sign in.",
                    true
                );
            } else if (result.data.error === "USERNAME_TAKEN") {
                showMessage("This username is already taken.");
            } else {
                showMessage("Please enter valid registration details.");
            }
        } catch (error) {
            showMessage("Unable to connect to the server.");
        }
    });

// Logout
document.getElementById("logout-button")
    .addEventListener("click", async function () {
        try {
            const result = await request("logout", "POST");

            if (result.ok) {
                showSection(loginSection);
                showMessage("You have signed out successfully.", true);
            } else {
                showMessage("Unable to sign out.");
            }
        } catch (error) {
            showMessage("Unable to connect to the server.");
        }
    });

// Check current session
async function checkSession() {
    try {
        const result = await request("me");

        if (result.ok) {
            showAccount(result.data);
        } else {
            showSection(loginSection);
        }
    } catch (error) {
        showSection(loginSection);
        showMessage("Unable to connect to the server.");
    }
}

checkSession();