"""멍멍 서바이벌의 브라우저용 Python 게임 규칙."""
import json
import math
import random
from dataclasses import dataclass

WIDTH, HEIGHT = 960, 690
DESKTOP_ARENA = (96, WIDTH - 96, HEIGHT)
MOBILE_ARENA = (0, 380, 590)
TOP = 84
DURATION = 30
MEAT_INTERVAL = 3
DOG_RADIUS, MEAT_RADIUS, OBSTACLE_RADIUS = 23, 17, 19
DOG_SPEED = 335
INK = "#492710"
SKY = "#6bd7f6"
PAPER = "#fffdf9"
ARROWS = {"Up", "Down", "Left", "Right"}


@dataclass(frozen=True)
class Level:
    target: int
    speed: float
    interval: float


LEVELS = (
    Level(3, 130, 0.96),
    Level(4, 157, 0.80),
    Level(5, 184, 0.66),
    Level(6, 211, 0.55),
    Level(7, 238, 0.45),
)


@dataclass
class Obstacle:
    x: float
    y: float
    kind: str


class Round:
    def __init__(self, index, rng=None, mobile=False):
        self.index = index
        self.level = LEVELS[index]
        self.rng = rng if rng is not None else random.Random()
        self.left, self.right, self.height = MOBILE_ARENA if mobile else DESKTOP_ARENA
        self.x, self.y = (self.left + self.right) / 2, self.height - 85
        self.elapsed = 0.0
        self.score = 0
        self.obstacles = []
        self.spawn_at = 0.55
        self.meat = self.place_meat()
        self.move_meat_at = MEAT_INTERVAL
        self.result = None

    def place_meat(self):
        previous = getattr(self, "meat", None)
        while True:
            point = (
                self.rng.randint(self.left + 48, self.right - 48),
                self.rng.randint(TOP + 48, self.height - 48),
            )
            if math.dist(point, (self.x, self.y)) >= 84 and (
                previous is None or math.dist(point, previous) >= 64
            ):
                return point

    def step(self, dt, keys):
        if self.result:
            return
        self.elapsed = min(DURATION, self.elapsed + dt)
        if self.elapsed >= DURATION:
            self.result = "TIME OVER"
            return

        dx = ("Right" in keys) - ("Left" in keys)
        dy = ("Down" in keys) - ("Up" in keys)
        scale = DOG_SPEED * dt / (math.hypot(dx, dy) or 1)
        self.x = min(self.right - DOG_RADIUS,
                     max(self.left + DOG_RADIUS, self.x + dx * scale))
        self.y = min(self.height - DOG_RADIUS, max(TOP + DOG_RADIUS, self.y + dy * scale))

        distance = (self.level.speed + 4.1 * self.elapsed) * dt
        for obstacle in self.obstacles:
            obstacle.y += distance
        self.obstacles = [item for item in self.obstacles if item.y - OBSTACLE_RADIUS < self.height]
        while self.elapsed >= self.spawn_at:
            self.obstacles.append(Obstacle(
                self.rng.randrange(self.left + OBSTACLE_RADIUS,
                                   self.right - OBSTACLE_RADIUS),
                TOP - OBSTACLE_RADIUS,
                self.rng.choice(("bone", "bomb")),
            ))
            self.spawn_at += self.level.interval

        player = self.x, self.y
        if any(math.dist(player, (item.x, item.y)) < DOG_RADIUS + OBSTACLE_RADIUS
               for item in self.obstacles):
            self.result = "GAME OVER"
            return
        if math.dist(player, self.meat) < DOG_RADIUS + MEAT_RADIUS:
            self.score += 1
            if self.score == self.level.target:
                self.result = "GAME CLEAR" if self.index == len(LEVELS) - 1 else "LEVEL CLEAR"
                return
            self.meat = self.place_meat()
            self.move_meat_at = self.elapsed + MEAT_INTERVAL
        elif self.elapsed >= self.move_meat_at:
            self.meat = self.place_meat()
            self.move_meat_at += MEAT_INTERVAL


round_in_play = None


def start_round(index, mobile=False):
    global round_in_play
    round_in_play = Round(index, mobile=mobile)
    return advance_round(0, "")


def advance_round(seconds, keys_csv):
    game = round_in_play
    keys = set(keys_csv.split(","))
    while seconds > 0 and not game.result:
        dt = min(seconds, 1 / 120)
        game.step(dt, keys)
        seconds -= dt
    return json.dumps({
        "index": game.index,
        "count": len(LEVELS),
        "elapsed": game.elapsed,
        "duration": DURATION,
        "size": [game.right if game.left == 0 else WIDTH, game.height],
        "arena": [game.left, TOP, game.right, game.height],
        "score": game.score,
        "target": game.level.target,
        "player": [game.x, game.y],
        "meat": game.meat,
        "obstacles": [[item.kind, item.x, item.y] for item in game.obstacles],
        "result": game.result,
    })
