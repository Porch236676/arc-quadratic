// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
// Quadratic funding round: contributors donate to projects; matching pool distributed by sum-of-sqrt^2.
contract ArcQuadratic {
    struct Round { address admin; string name; uint256 matchingPool; uint256 endTime; bool finalized; uint256 createdAt; }
    Round[] public rounds;
    struct Project { uint256 roundId; address owner; string name; uint256 totalContrib; uint256 contributorCount; uint256 sumSqrt; uint256 matched; }
    Project[] public projects;
    mapping(uint256 => uint256[]) public roundProjects;
    mapping(uint256 => mapping(address => uint256)) public contributed; // projectId => user => amount
    event RoundCreated(uint256 indexed id, string name, uint256 pool);
    event ProjectAdded(uint256 indexed id, uint256 roundId, string name);
    event Contributed(uint256 indexed projectId, address donor, uint256 amount);
    event Finalized(uint256 indexed roundId);
    function createRound(string calldata name, uint256 durationDays) external payable {
        require(msg.value > 0, "Matching pool required");
        rounds.push(Round(msg.sender, name, msg.value, block.timestamp + durationDays*1 days, false, block.timestamp));
        emit RoundCreated(rounds.length-1, name, msg.value);
    }
    function addProject(uint256 roundId, string calldata name) external {
        require(block.timestamp < rounds[roundId].endTime, "Round ended");
        uint256 id = projects.length;
        projects.push(Project(roundId, msg.sender, name, 0, 0, 0, 0));
        roundProjects[roundId].push(id);
        emit ProjectAdded(id, roundId, name);
    }
    function isqrt(uint256 x) internal pure returns (uint256 y) { uint256 z=(x+1)/2; y=x; while(z<y){ y=z; z=(x/z+z)/2; } }
    function contribute(uint256 projectId) external payable {
        Project storage p = projects[projectId];
        require(block.timestamp < rounds[p.roundId].endTime && msg.value > 0, "Closed");
        uint256 prev = contributed[projectId][msg.sender];
        if (prev == 0) p.contributorCount++;
        // update sumSqrt: remove old sqrt, add new sqrt of cumulative
        if (prev > 0) p.sumSqrt -= isqrt(prev * 1e18);
        contributed[projectId][msg.sender] = prev + msg.value;
        p.sumSqrt += isqrt((prev + msg.value) * 1e18);
        p.totalContrib += msg.value;
        (bool ok,) = payable(p.owner).call{value: msg.value}(""); require(ok,"f");
        emit Contributed(projectId, msg.sender, msg.value);
    }
    function finalize(uint256 roundId) external {
        Round storage r = rounds[roundId];
        require(msg.sender == r.admin && !r.finalized && block.timestamp >= r.endTime, "Cannot finalize");
        r.finalized = true;
        uint256[] memory pids = roundProjects[roundId];
        uint256 totalSquares;
        for (uint256 i=0;i<pids.length;i++){ uint256 sq = projects[pids[i]].sumSqrt * projects[pids[i]].sumSqrt / 1e18; totalSquares += sq; }
        if (totalSquares == 0) return;
        for (uint256 i=0;i<pids.length;i++){
            Project storage p = projects[pids[i]];
            uint256 sq = p.sumSqrt * p.sumSqrt / 1e18;
            uint256 match_ = r.matchingPool * sq / totalSquares;
            p.matched = match_;
            if (match_ > 0) { (bool ok,) = payable(p.owner).call{value: match_}(""); require(ok,"f"); }
        }
        emit Finalized(roundId);
    }
    function getRound(uint256 id) external view returns (Round memory) { return rounds[id]; }
    function getProject(uint256 id) external view returns (Project memory) { return projects[id]; }
    function getRoundProjects(uint256 id) external view returns (uint256[] memory) { return roundProjects[id]; }
    function totalRounds() external view returns (uint256) { return rounds.length; }
}