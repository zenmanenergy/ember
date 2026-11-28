# Deploying Ember

Ember runs as one Node process on port 3101. It serves both the game files and the websocket, so the web server only needs one route:

- games.socrates.guru/ember/ - the game
- games.socrates.guru/ember/ws - websocket
- games.socrates.guru/ember/health - returns "ok"
- games.socrates.guru/ember/status - rooms, matches, players and tick times as JSON (deploy.sh reads it)

## First-time setup on the server

1. Make sure Node.js 20 or newer is installed:

   ```
   node -v
   ```

2. Check that port 3101 is free (no output means it's free):

   ```
   sudo ss -ltnp | grep 3101
   ```

   If it's taken, pick another port and change it in Server/ember.service and in the nginx block below. deploy.sh reads the port from the EMBER_PORT environment variable (default 3101).

3. Clone the repo:

   ```
   sudo mkdir -p /opt/games
   cd /opt/games
   sudo git clone git@github.com:zenmanenergy/ember.git
   sudo chown -R $USER:$USER /opt/games/ember
   ```

4. Install the systemd service:

   ```
   sudo cp /opt/games/ember/Server/ember.service /etc/systemd/system/ember.service
   sudo systemctl daemon-reload
   sudo systemctl enable ember
   ```

   The service runs as www-data. If the folder isn't readable by www-data, either change the User/Group lines in the service file or run: sudo chmod -R o+rX /opt/games/ember

5. Add this block inside the games.socrates.guru server block in nginx (the one listening on 443):

   ```
   location /ember/ {
       proxy_pass http://127.0.0.1:3101;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
       proxy_read_timeout 3600s;
   }
   ```

   Then test and reload nginx:

   ```
   sudo nginx -t
   sudo systemctl reload nginx
   ```

   The long read timeout keeps idle websocket connections from being dropped mid-game.

6. Deploy:

   ```
   cd /opt/games/ember
   chmod +x deploy.sh
   ./deploy.sh
   ```

## Every deploy after that

```
cd /opt/games/ember
./deploy.sh
```

It checks for games in progress, pulls, installs packages, runs the tests, builds, restarts the service and checks the health endpoint.

Restarting ends every game on the server (players are told their game ended because of an update). If anyone is playing, deploy.sh says how many games and players, and asks before going ahead; answering no stops it before anything changes. To skip the question:

```
./deploy.sh --force
```

To see what's running at any time:

```
curl -s http://127.0.0.1:3101/ember/status
```

## Reconnects and nginx

Players who lose their connection get back into their game automatically (their seat is held for 2 minutes). The nginx block above already handles this: no change is needed. The server pings every connection every 5 seconds, which also keeps nginx from timing out quiet connections.

## Checking performance

The budgets (docs/style-guide.md, section 10) can be checked on the server itself, with no players affected:

```
cd /opt/games/ember
npm run stress
```

It runs a full 8 player battle without a network and prints the tick time and bandwidth per player. It ends with OK or FAIL. Each running match's tick time is also in /ember/status (p99 over the last minute).

## Logs

```
sudo journalctl -u ember -f
```
