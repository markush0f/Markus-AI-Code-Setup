import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { relative, resolve, sep } from "node:path";

const SYSTEM_DIRS = ["/etc", "/boot", "/usr", "/bin", "/sbin", "/lib", "/lib64", "/opt", "/root", "/var/lib", "/var/spool"];
const HARMLESS_DEVICES = new Set(["/dev/null", "/dev/zero", "/dev/tty", "/dev/stdin", "/dev/stdout", "/dev/stderr"]);
const HOME_FILES = new Set([".bashrc", ".bash_profile", ".bash_logout", ".profile", ".zshrc", ".zprofile", ".zlogin", ".zshenv"]);
const MUTATIONS: [RegExp, string][] = [
  [/\b(?:mkfs(?:\.\w+)?|fdisk|parted|wipefs)\b/, "Modificar discos o particiones"],
  [/\b(?:mount|umount)\b/, "Cambiar montajes del sistema"],
  [/\b(?:shutdown|reboot|poweroff|halt)\b/, "Apagar o reiniciar el equipo"],
  [/\b(?:apt(?:-get)?|dnf|yum|pacman|zypper|rpm)\b[^\n;&|]*\b(?:install|remove|uninstall|erase|purge|upgrade|update|dist-upgrade|autoremove|reinstall)\b/, "Modificar paquetes del sistema"],
  [/\bsystemctl\b[^\n;&|]*\b(?:start|stop|restart|reload|enable|disable|mask|unmask|edit|daemon-reload|isolate)\b|\bservice\b[^\n;&|]*\b(?:start|stop|restart|reload)\b/, "Cambiar servicios del sistema"],
  [/(?:^|[\s;|&])(?:useradd|usermod|userdel|groupadd|groupdel|passwd|chpasswd|visudo)(?:\s|$)/, "Modificar usuarios o contraseñas del sistema"],
  [/\b(?:npm|pnpm|yarn|bun)\b[^\n;&|]*\s(?:-[^\s]*g[^\s]*|--global)\b/, "Instalar paquetes de forma global"],
];

function canonical(path: string): string {
  try { return realpathSync(path); } catch {
    const parent = resolve(path, "..");
    return parent === path ? path : resolve(canonical(parent), relative(parent, path));
  }
}

function expand(path: string): string {
  if (path === "~" || path === "$HOME") return homedir();
  if (path.startsWith("~/")) return resolve(homedir(), path.slice(2));
  if (path.startsWith("$HOME/")) return resolve(homedir(), path.slice(6));
  return path;
}

export function criticalWritePath(path: string, cwd: string): boolean {
  const cleaned = path.replace(/[),;]+$/g, "");
  if (cleaned === "/" || cleaned === "/*" || cleaned.startsWith("/*")) return true;
  const absolute = canonical(resolve(cwd, expand(cleaned)));
  if (absolute === "/" || absolute === homedir()) return true;
  if (SYSTEM_DIRS.some(dir => absolute === dir || absolute.startsWith(`${dir}${sep}`))) return true;
  if (absolute.startsWith(`${sep}dev${sep}`) && !HARMLESS_DEVICES.has(absolute)) return true;
  const fromHome = relative(homedir(), absolute);
  if (fromHome.startsWith("..") || fromHome === "") return false;
  const [first, second] = fromHome.split(sep);
  return HOME_FILES.has(first ?? "") || first === ".ssh" || first === ".gnupg" || (first === ".config" && second === "systemd");
}

function writesSomething(command: string): boolean {
  return /\b(?:rm|rmdir|unlink|shred|mv|cp|install|tee|chmod|chown|chgrp|ln|mkdir|truncate|dd|crontab)\b/.test(command) ||
    /\b(?:sed|perl)\b[^\n;&|]*\s-\w*i/.test(command) || /\bfind\b[^\n]*\s-delete\b/.test(command) || /(?:^|[^<])>{1,2}/.test(command);
}

export function commandReason(command: string, cwd = process.cwd()): string | undefined {
  const normalized = command.replace(/["']/g, "").replace(/^\s*(?:sudo|doas|pkexec)\s+/, "");
  const mutation = MUTATIONS.find(([pattern]) => pattern.test(normalized));
  if (mutation) return mutation[1];
  if (!writesSomething(normalized)) return undefined;
  if (normalized.split(/\s+/).map(part => part.replace(/^[<>]+/, "")).some(part => criticalWritePath(part, cwd))) return "Escribir o borrar un archivo crítico del sistema";
  if (/\bdd\b/.test(normalized) && /\/dev\/(?!null\b|zero\b|tty\b)/.test(normalized)) return "Escribir en un dispositivo del sistema";
}
