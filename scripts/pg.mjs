#!/usr/bin/env node
/**
 * Control the portable PostgreSQL used for local development.
 *
 *   node scripts/pg.mjs start|stop|status|psql|reset
 *
 * The server is a plain PostgreSQL 17 install under %LOCALAPPDATA% -- not a
 * Windows service and not elevated, so it starts and stops with the project and
 * leaves nothing behind but its own folder. It listens on loopback:5433 so it
 * never collides with a standard install on 5432.
 */

import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT =
  process.env.FTC_PG_HOME ??
  path.join(process.env.LOCALAPPDATA ?? path.join(process.env.HOME ?? '.', '.local'), 'ftc-command-center-pg');

const BIN = path.join(ROOT, 'pgsql', 'bin');
const DATA = path.join(ROOT, 'data');
const LOG = path.join(ROOT, 'server.log');
const PORT = process.env.FTC_PG_PORT ?? '5433';
const DB = 'ftc_command_center';

const exe = (name) => path.join(BIN, process.platform === 'win32' ? `${name}.exe` : name);

function requireInstall() {
  if (existsSync(exe('pg_ctl'))) return;
  console.error(
    [
      `No PostgreSQL found at ${ROOT}.`,
      '',
      'Install the portable binaries:',
      '  1. Download the Windows x64 "binaries" zip from',
      '     https://www.enterprisedb.com/download-postgresql-binaries',
      `  2. Extract it so that ${path.join(ROOT, 'pgsql', 'bin')} exists`,
      '  3. node scripts/pg.mjs reset   (initialises the cluster and database)',
      '',
      'Or point FTC_PG_HOME at an existing extracted copy.',
    ].join('\n'),
  );
  process.exit(1);
}

function run(file, args, options = {}) {
  const result = spawnSync(file, args, {
    stdio: 'inherit',
    env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD ?? 'ftclocal' },
    ...options,
  });
  return result.status ?? 1;
}

function capture(file, args) {
  const result = spawnSync(file, args, {
    encoding: 'utf8',
    env: { ...process.env, PGPASSWORD: process.env.PGPASSWORD ?? 'ftclocal' },
  });
  return `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
}

const command = process.argv[2] ?? 'status';

switch (command) {
  case 'start': {
    requireInstall();
    if (capture(exe('pg_isready'), ['-h', 'localhost', '-p', PORT, '-U', 'postgres', '-d', DB]).includes('accepting')) {
      console.log(`PostgreSQL already running on localhost:${PORT}.`);
      break;
    }
    /**
     * Launching the server is fiddly on Windows: a child that shares this
     * console also receives its console-control events, so closing the shell --
     * or any Ctrl+C reaching the process group -- takes the whole cluster down
     * with STATUS_CONTROL_C_EXIT (0xC000013A). PowerShell's Start-Process with
     * a hidden window gives a genuinely detached process with no console
     * attached, which survives the shell that started it.
     */
    if (process.platform === 'win32') {
      const psArgs = [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Start-Process -FilePath '${exe('pg_ctl')}' -ArgumentList '-D','${DATA}','-l','${LOG}','start' -WindowStyle Hidden`,
      ];
      spawnSync('powershell.exe', psArgs, { stdio: 'ignore' });
    } else {
      const child = spawn(exe('pg_ctl'), ['-D', DATA, '-l', LOG, 'start'], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    }

    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      if (capture(exe('pg_isready'), ['-h', 'localhost', '-p', PORT, '-U', 'postgres', '-d', DB]).includes('accepting')) {
        console.log(`PostgreSQL ready on localhost:${PORT} (log: ${LOG})`);
        process.exit(0);
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
    }
    console.error(`PostgreSQL did not become ready within 20s. Check ${LOG}.`);
    process.exit(1);
    break;
  }

  case 'stop': {
    requireInstall();
    process.exit(run(exe('pg_ctl'), ['-D', DATA, '-m', 'fast', 'stop']));
    break;
  }

  case 'status': {
    requireInstall();
    console.log(capture(exe('pg_isready'), ['-h', 'localhost', '-p', PORT, '-U', 'postgres', '-d', DB]) || 'no response');
    break;
  }

  case 'psql': {
    requireInstall();
    process.exit(run(exe('psql'), ['-h', 'localhost', '-p', PORT, '-U', 'postgres', '-d', DB, ...process.argv.slice(3)]));
    break;
  }

  case 'reset': {
    requireInstall();
    if (!existsSync(DATA)) {
      console.error(
        [
          `No cluster at ${DATA}. Initialise one first:`,
          `  ${exe('initdb')} -D "${DATA}" -U postgres --pwfile=<file containing the password> --encoding=UTF8 --locale=C`,
          `then append "port = ${PORT}" and "listen_addresses = 'localhost'" to ${path.join(DATA, 'postgresql.conf')}.`,
        ].join('\n'),
      );
      process.exit(1);
    }
    run(exe('psql'), ['-h', 'localhost', '-p', PORT, '-U', 'postgres', '-c', `DROP DATABASE IF EXISTS ${DB};`]);
    run(exe('psql'), ['-h', 'localhost', '-p', PORT, '-U', 'postgres', '-c', `CREATE DATABASE ${DB};`]);
    console.log(`Recreated ${DB}. Run "npm run db:push" to apply the schema.`);
    break;
  }

  default:
    console.error(`Unknown command "${command}". Use start, stop, status, psql or reset.`);
    process.exit(1);
}
