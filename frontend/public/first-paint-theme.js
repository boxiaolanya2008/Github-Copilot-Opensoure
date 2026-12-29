// Classic, parser-blocking script: the saved appearance must win before the
// document can paint, even while the module entry and its imports are loading.
// Only read tone/background here; bootstrap.ts restores resolved theme selectors.
(() => {
	let snapshot = null;
	try {
		const value = JSON.parse(
			localStorage.getItem("copilot.first-paint-theme.v2"),
		);
		if (
			value &&
			typeof value.themeName === "string" &&
			(value.mode === "light" ||
				value.mode === "dark" ||
				value.mode === "system") &&
			value.appearance &&
			(value.appearance.source === "github" ||
				value.appearance.source === "external") &&
			typeof value.backgrounds === "object" &&
			value.backgrounds !== null
		) {
			snapshot = value;
		}
	} catch {
		// Storage is an optional cache; blocked or corrupt storage uses the OS tone.
	}
	const mode = snapshot?.mode ?? "system";
	const tone =
		mode === "dark" ||
		(mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches)
			? "dark"
			: "light";
	const html = document.documentElement;
	html.style.colorScheme = tone;
	html.setAttribute("data-theme-tone", tone);
	const background = snapshot?.backgrounds[tone];
	if (typeof background === "string" && /^#[0-9a-f]{6}$/i.test(background)) {
		html.style.setProperty("--first-paint-background", background);
	}
})();
