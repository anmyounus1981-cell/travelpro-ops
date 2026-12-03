import { travelHref, type TravelLanguage } from "@/lib/travel-language";
import styles from "./language-toggle.module.css";

export function LanguageToggle({ path, language, offer }: {
  path: "/travel" | "/inquire";
  language: TravelLanguage;
  offer?: string;
}) {
  return (
    <div className={styles.toggle} aria-label={language === "bn" ? "ভাষা" : "Language"}>
      {/* Locale changes load a new document so the root language changes with the page. */}
      <a href={travelHref(path, "en", offer)} lang="en" hrefLang="en" aria-current={language === "en" ? "page" : undefined}>EN</a>
      <a href={travelHref(path, "bn", offer)} lang="bn" hrefLang="bn" aria-current={language === "bn" ? "page" : undefined}>বাংলা</a>
    </div>
  );
}
