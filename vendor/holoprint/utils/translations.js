// Adapted from HoloPrint v1.4.0, SuperLlama88888 and contributors. CC BY-NC-SA 4.0. See NOTICE.md.
import { warning } from "../../../src/holoprint/resources.ts";
import {localAsset} from "../../../src/holoprint/resources.ts";
import { jsonc } from "./conversions.js";

let translationLanguages = {};
export async function loadTranslationLanguage(language) {
	translationLanguages[language] ??= await localAsset(`translations/${language}.json`).then(res => jsonc(res)).catch(() => {
		warning(`Failed to load language ${language} for translations!`);
		return {};
	});
}
/**
 * Looks up a translation from translations/`language`.json
 * @param {string} translationKey
 * @param {string} language
 * @returns {string | undefined}
 */
export function translate(translationKey, language) {
	if(!(language in translationLanguages)) {
		warning(`Language ${language} not loaded for translation!`);
		return undefined;
	}
	return translationLanguages[language][translationKey]?.replaceAll(/`([^`]+)`/g, "<code>$1</code>")?.replaceAll(/\[([^\]]+)\]\(([^\)]+)\)/g, `<a href="$2" target="_blank">$1</a>`);
}
