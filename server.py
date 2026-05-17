#!/usr/bin/env python3
import json
import os
import urllib.parse
from http.server import HTTPServer, BaseHTTPRequestHandler
from datetime import datetime, timedelta

DATA_FILE = 'data.json'

def load_data():
    if os.path.exists(DATA_FILE):
        with open(DATA_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    return {'challenges': {}, 'users': {}, 'checkins': {}, 'comments': {}, 'likes': {}}

def save_data(data):
    with open(DATA_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

def get_today_str():
    return datetime.now().strftime('%Y-%m-%d')

def get_date_str(days_ago=0):
    return (datetime.now() - timedelta(days=days_ago)).strftime('%Y-%m-%d')

class Handler(BaseHTTPRequestHandler):
    def _set_headers(self, status=200, content_type='application/json'):
        self.send_response(status)
        self.send_header('Content-type', content_type)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_OPTIONS(self):
        self._set_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        if path == '/' or path.startswith('/static/'):
            self.serve_static(path)
            return

        data = load_data()
        today = get_today_str()

        if path == '/api/challenges':
            result = []
            for cid, c in data['challenges'].items():
                participant_count = len([p for p in data['users'].values() if cid in p.get('challenges', {})])
                result.append({**c, 'id': cid, 'participant_count': participant_count})
            self._set_headers()
            self.wfile.write(json.dumps(result).encode('utf-8'))
            return

        if path.startswith('/api/challenge/'):
            cid = path.split('/')[-1]
            if cid in data['challenges']:
                challenge = data['challenges'][cid]
                participants = []
                today_dt = datetime.now()
                for uid, u in data['users'].items():
                    if cid in u.get('challenges', {}):
                        user_challenge = u['challenges'][cid]
                        if user_challenge.get('status') == 'active':
                            last_date_str = user_challenge.get('last_checkin_date')
                            if last_date_str:
                                last_date = datetime.strptime(last_date_str, '%Y-%m-%d')
                                days_since = (today_dt - last_date).days
                                if days_since > 3:
                                    user_challenge['status'] = 'failed'
                                    save_data(data)
                        checkin_dates = [ci['date'] for ci in data['checkins'].values() if ci['challenge_id'] == cid and ci['user_id'] == uid]
                        last_checkin = max(checkin_dates) if checkin_dates else None
                        participants.append({
                            'user_id': uid,
                            'username': u['username'],
                            'avatar': u.get('avatar', ''),
                            'streak': user_challenge.get('streak', 0),
                            'total_days': len(checkin_dates),
                            'progress': min(100, int(len(checkin_dates) / challenge['duration_days'] * 100)),
                            'last_checkin': last_checkin,
                            'status': user_challenge.get('status', 'active')
                        })
                today_checkins = []
                for ci_id, ci in data['checkins'].items():
                    if ci['challenge_id'] == cid and ci['date'] == today:
                        user = data['users'].get(ci['user_id'], {})
                        likes = [k for k, v in data['likes'].items() if v['checkin_id'] == ci_id]
                        comments = [k for k, v in data['comments'].items() if v['checkin_id'] == ci_id]
                        today_checkins.append({
                            **ci, 'id': ci_id,
                            'username': user.get('username', '匿名'),
                            'avatar': user.get('avatar', ''),
                            'likes_count': len(likes),
                            'comments_count': len(comments)
                        })
                result = {**challenge, 'id': cid, 'participants': participants, 'today_checkins': today_checkins}
                self._set_headers()
                self.wfile.write(json.dumps(result).encode('utf-8'))
                return
            self._set_headers(404)
            self.wfile.write(json.dumps({'error': '挑战不存在'}).encode('utf-8'))
            return

        if path.startswith('/api/user/'):
            uid = path.split('/')[-1]
            if uid in data['users']:
                user = data['users'][uid]
                user_challenges = []
                for cid, uc in user.get('challenges', {}).items():
                    challenge = data['challenges'].get(cid)
                    if challenge:
                        checkin_dates = [ci['date'] for ci in data['checkins'].values() if ci['challenge_id'] == cid and ci['user_id'] == uid]
                        user_challenges.append({
                            'challenge_id': cid,
                            'title': challenge['title'],
                            'cover': challenge.get('cover', ''),
                            'streak': uc.get('streak', 0),
                            'total_days': len(checkin_dates),
                            'progress': min(100, int(len(checkin_dates) / challenge['duration_days'] * 100)),
                            'status': uc.get('status', 'active')
                        })
                result = {**user, 'id': uid, 'challenges': user_challenges}
                self._set_headers()
                self.wfile.write(json.dumps(result).encode('utf-8'))
                return
            self._set_headers(404)
            self.wfile.write(json.dumps({'error': '用户不存在'}).encode('utf-8'))
            return

        if path.startswith('/api/checkins/'):
            cid = path.split('/')[-1]
            all_checkins = []
            for ci_id, ci in data['checkins'].items():
                if ci['challenge_id'] == cid:
                    user = data['users'].get(ci['user_id'], {})
                    likes = [k for k, v in data['likes'].items() if v['checkin_id'] == ci_id]
                    comments = []
                    for co_id, co in data['comments'].items():
                        if co['checkin_id'] == ci_id:
                            comment_user = data['users'].get(co['user_id'], {})
                            comments.append({
                                **co, 'id': co_id,
                                'username': comment_user.get('username', '匿名')
                            })
                    all_checkins.append({
                        **ci, 'id': ci_id,
                        'username': user.get('username', '匿名'),
                        'avatar': user.get('avatar', ''),
                        'likes_count': len(likes),
                        'comments': comments
                    })
            all_checkins.sort(key=lambda x: x['created_at'], reverse=True)
            self._set_headers()
            self.wfile.write(json.dumps(all_checkins).encode('utf-8'))
            return

        if path.startswith('/api/heatmap/'):
            parts = path.split('/')
            uid = parts[-2]
            cid = parts[-1]
            checkin_dates = {}
            for ci_id, ci in data['checkins'].items():
                if ci['challenge_id'] == cid and ci['user_id'] == uid:
                    checkin_dates[ci['date']] = ci.get('mood', 3)
            self._set_headers()
            self.wfile.write(json.dumps(checkin_dates).encode('utf-8'))
            return

        if path == '/api/rankings':
            cid = query.get('challenge_id', [None])[0]
            rankings = []
            for uid, u in data['users'].items():
                challenges = u.get('challenges', {})
                if cid and cid not in challenges:
                    continue
                target_cid = cid if cid else next(iter(challenges.keys()), None)
                if not target_cid:
                    continue
                uc = challenges[target_cid]
                checkin_dates = [ci['date'] for ci in data['checkins'].values() if ci['challenge_id'] == target_cid and ci['user_id'] == uid]
                total_likes = 0
                for ci_id, ci in data['checkins'].items():
                    if ci['challenge_id'] == target_cid and ci['user_id'] == uid:
                        total_likes += len([k for k, v in data['likes'].items() if v['checkin_id'] == ci_id])
                rankings.append({
                    'user_id': uid,
                    'username': u['username'],
                    'avatar': u.get('avatar', ''),
                    'streak': uc.get('streak', 0),
                    'total_days': len(checkin_dates),
                    'total_likes': total_likes
                })
            sort_by = query.get('sort_by', ['total_days'])[0]
            rankings.sort(key=lambda x: x.get(sort_by, 0), reverse=True)
            self._set_headers()
            self.wfile.write(json.dumps(rankings[:20]).encode('utf-8'))
            return

        self._set_headers(404)
        self.wfile.write(json.dumps({'error': 'Not Found'}).encode('utf-8'))

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')
        params = json.loads(body) if body else {}

        data = load_data()
        today = get_today_str()

        if path == '/api/challenge':
            cid = 'c_' + str(int(datetime.now().timestamp() * 1000))
            challenge = {
                'title': params['title'],
                'description': params.get('description', ''),
                'duration_days': int(params['duration_days']),
                'daily_requirement': params.get('daily_requirement', ''),
                'participation_type': params.get('participation_type', 'public'),
                'cover': params.get('cover', ''),
                'creator_id': params.get('creator_id', 'u_default'),
                'created_at': datetime.now().isoformat()
            }
            data['challenges'][cid] = challenge
            save_data(data)
            self._set_headers(201)
            self.wfile.write(json.dumps({'id': cid, **challenge}).encode('utf-8'))
            return

        if path == '/api/user':
            uid = params.get('user_id', 'u_' + str(int(datetime.now().timestamp() * 1000)))
            if uid not in data['users']:
                data['users'][uid] = {
                    'username': params.get('username', '用户' + uid[-4:]),
                    'avatar': params.get('avatar', ''),
                    'challenges': {},
                    'created_at': datetime.now().isoformat()
                }
                save_data(data)
            self._set_headers()
            self.wfile.write(json.dumps({'id': uid, **data['users'][uid]}).encode('utf-8'))
            return

        if path == '/api/join':
            cid = params['challenge_id']
            uid = params['user_id']
            if cid not in data['challenges']:
                self._set_headers(404)
                self.wfile.write(json.dumps({'error': '挑战不存在'}).encode('utf-8'))
                return
            if uid not in data['users']:
                data['users'][uid] = {'username': '用户' + uid[-4:], 'avatar': '', 'challenges': {}}
            if cid not in data['users'][uid]['challenges']:
                data['users'][uid]['challenges'][cid] = {
                    'joined_at': datetime.now().isoformat(),
                    'streak': 0,
                    'last_checkin_date': None,
                    'status': 'active'
                }
                save_data(data)
            self._set_headers()
            self.wfile.write(json.dumps({'status': 'success'}).encode('utf-8'))
            return

        if path == '/api/checkin':
            cid = params['challenge_id']
            uid = params['user_id']
            existing = None
            for ci_id, ci in data['checkins'].items():
                if ci['challenge_id'] == cid and ci['user_id'] == uid and ci['date'] == today:
                    existing = ci_id
                    break
            if existing:
                self._set_headers(400)
                self.wfile.write(json.dumps({'error': '今日已打卡'}).encode('utf-8'))
                return
            ci_id = 'ci_' + str(int(datetime.now().timestamp() * 1000))
            checkin = {
                'challenge_id': cid,
                'user_id': uid,
                'date': today,
                'content': params.get('content', ''),
                'image_url': params.get('image_url', ''),
                'mood': int(params.get('mood', 3)),
                'created_at': datetime.now().isoformat()
            }
            data['checkins'][ci_id] = checkin
            if uid in data['users'] and cid in data['users'][uid]['challenges']:
                uc = data['users'][uid]['challenges'][cid]
                last_date = uc.get('last_checkin_date')
                yesterday = get_date_str(1)
                if last_date == yesterday:
                    uc['streak'] = uc.get('streak', 0) + 1
                elif last_date != today:
                    uc['streak'] = 1
                uc['last_checkin_date'] = today
                checkin_dates = [ci['date'] for ci in data['checkins'].values() if ci['challenge_id'] == cid and ci['user_id'] == uid]
                if len(checkin_dates) >= data['challenges'][cid]['duration_days']:
                    uc['status'] = 'completed'
            save_data(data)
            self._set_headers(201)
            self.wfile.write(json.dumps({'id': ci_id, **checkin}).encode('utf-8'))
            return

        if path == '/api/like':
            ci_id = params['checkin_id']
            uid = params['user_id']
            like_id = f'like_{ci_id}_{uid}'
            if like_id in data['likes']:
                del data['likes'][like_id]
                action = 'unlike'
            else:
                data['likes'][like_id] = {'checkin_id': ci_id, 'user_id': uid, 'created_at': datetime.now().isoformat()}
                action = 'like'
            save_data(data)
            self._set_headers()
            self.wfile.write(json.dumps({'action': action}).encode('utf-8'))
            return

        if path == '/api/comment':
            ci_id = params['checkin_id']
            uid = params['user_id']
            co_id = 'co_' + str(int(datetime.now().timestamp() * 1000))
            comment = {
                'checkin_id': ci_id,
                'user_id': uid,
                'content': params['content'],
                'mentions': params.get('mentions', []),
                'created_at': datetime.now().isoformat()
            }
            data['comments'][co_id] = comment
            save_data(data)
            user = data['users'].get(uid, {})
            self._set_headers(201)
            self.wfile.write(json.dumps({'id': co_id, **comment, 'username': user.get('username', '匿名')}).encode('utf-8'))
            return

        self._set_headers(404)
        self.wfile.write(json.dumps({'error': 'Not Found'}).encode('utf-8'))

    def serve_static(self, path):
        if path == '/':
            path = '/static/index.html'
        file_path = '.' + path
        if os.path.exists(file_path) and os.path.isfile(file_path):
            ext = os.path.splitext(file_path)[1]
            content_type = {
                '.html': 'text/html; charset=utf-8',
                '.css': 'text/css; charset=utf-8',
                '.js': 'application/javascript; charset=utf-8',
                '.svg': 'image/svg+xml',
                '.png': 'image/png',
                '.jpg': 'image/jpeg',
                '.gif': 'image/gif'
            }.get(ext, 'application/octet-stream')
            self._set_headers(200, content_type)
            with open(file_path, 'rb') as f:
                self.wfile.write(f.read())
        else:
            self._set_headers(404)
            self.wfile.write(b'Not Found')

if __name__ == '__main__':
    server = HTTPServer(('0.0.0.0', 8080), Handler)
    print('Server running at http://localhost:8080')
    server.serve_forever()
