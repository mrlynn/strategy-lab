---
title: MongoDB
description: Set up the database on your own computer (Mac, Windows, Linux or Docker) or in a free MongoDB Atlas cluster.
section: Install the stack
order: 3
---

MongoDB is the database. It holds every price, your stocks, strategies, backtest results and
settings. Strategy Lab needs MongoDB 8. You have two choices:

- **On your computer** (recommended): free, fast, and your data never leaves your machine.
- **MongoDB Atlas**: a free cloud cluster. Handy if you want to run Strategy Lab on more than one
  computer against the same data.

Ten years of daily prices for a few hundred tickers takes well under 1 GB, so either fits easily.

## On your computer

:::os
@mac
With [Homebrew](https://brew.sh):

```sh
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community
```

The last line starts it now and every time the Mac starts. Check it with `brew services list`: it
should say `started`.
@windows
```powershell
winget install MongoDB.Server
```

This installs MongoDB as a Windows service that starts with Windows (Windows asks for permission). If
it isn't running afterwards, open **Services**, find **MongoDB Server**, press **Start**, and set its
startup type to **Automatic**.

MongoDB only makes an Intel/AMD (x64) version for Windows. On an ARM PC, or Windows in a virtual
machine on an Apple silicon Mac, use [MongoDB Atlas](#in-the-cloud-with-mongodb-atlas) if the local one won't start.
@linux
Follow [MongoDB's install guide for Linux](https://www.mongodb.com/docs/manual/administration/install-on-linux/)
for your distribution (it adds MongoDB's own package repository), then:

```sh
sudo systemctl enable --now mongod
```

Or use Docker, below.
@docker
Works on any system with [Docker](https://www.docker.com/products/docker-desktop/). This is the same
command the wizard runs:

```sh
docker run -d --name strategy-lab-mongo --restart unless-stopped \
  -p 127.0.0.1:27017:27017 -v strategy-lab-mongo:/data/db mongo:8
```

The data lives in the `strategy-lab-mongo` volume, so it survives restarts and updates. The port is
only open to your own computer.
:::

Your connection string is then:

```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=strategy_lab
```

:::note One server is fine
A single local server works perfectly. The worker checks for new jobs every 5 seconds. Atlas is
always a "replica set", which lets the worker hear about new jobs instantly; that's the only
difference you'd notice.
:::

## In the cloud with MongoDB Atlas

1. Sign up at <https://www.mongodb.com/cloud/atlas/register>.
2. Create a cluster and choose the **Free** tier. Any region near you is fine.
3. Under **Database Access** (or the quick-start screen), add a **database user** with a user name and
   password. Use letters and numbers only in the password; it saves escaping trouble later.
4. Under **Network Access**, press **Add IP Address**, then **Add Current IP Address**. Do this again if
   you use Strategy Lab from another network.
5. On the cluster, press **Connect**, then **Drivers**, and copy the connection string. It looks like
   `mongodb+srv://user:<db_password>@cluster0.abcde.mongodb.net/`.
6. Replace `<db_password>` with your password and put it in `.env.local`:

```env
MONGODB_URI=mongodb+srv://strategylab:yourpassword@cluster0.abcde.mongodb.net/
MONGODB_DB=strategy_lab
```

If your password has any of `@ : / ? #`, it has to be URL-encoded (for example `@` becomes `%40`).
Easier: make a new database user with a plain password.

## Create the collections

Once the connection string is in `.env.local`:

```sh
npm run db:setup
```

This creates every collection and index Strategy Lab uses: `bars` (a time series collection of daily
prices), strategies, backtest runs, trades, jobs, news, Congress trades and the rest. It's safe to run
again, and new features sometimes add collections, so run it after updates too.

## Check it

```sh
npm run doctor
```

The **MongoDB** line shows the server version and whether it's a single server or a replica set.

## Looking inside (optional)

[MongoDB Compass](https://www.mongodb.com/products/tools/compass) is a free app for browsing the data.
Connect it with the same `MONGODB_URI` and open the `strategy_lab` database.

## Problems

- **`connect ECONNREFUSED 127.0.0.1:27017`**: MongoDB isn't running. Start it as above for your system;
  with Docker, `docker start strategy-lab-mongo`.
- **Atlas: `bad auth` or `Authentication failed`**: wrong user name or password in the string.
- **Atlas: the connection times out**: your IP address isn't on the Network Access list.

More in [troubleshooting](troubleshooting.md#mongodb).
